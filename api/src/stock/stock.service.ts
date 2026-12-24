import { Injectable } from '@nestjs/common';
import { createHash } from 'crypto';
import { DataSource, EntityManager, In } from 'typeorm';
import { Lot } from '../catalog/lot.entity';
import { Warehouse } from '../catalog/warehouse.entity';
import { businessDay } from '../common/clock';
import { DomainError } from '../common/domain-error';
import { violatedUnique } from '../common/postgres-error';
import { emitEvent } from '../messaging/outbox';
import { StockBalance } from './stock-balance.entity';
import { DocumentType, StockDocument } from './stock-document.entity';
import { StockMovement } from './stock-movement.entity';
import { NewDocument, PostInput, ReverseInput, StockChange } from './stock.types';

const IDEMPOTENCY_CONSTRAINT = 'stock_documents_created_by_idempotency_key_key';
const REVERSED_ONCE_CONSTRAINT = 'stock_documents_reverses_id_key';

/**
 * Nơi duy nhất được thay đổi tồn kho. Phiếu nhập, xuất, hủy và đảo đều đi qua post(),
 * nên quy tắc khóa, kiểm tra và ghi sổ chỉ viết một lần.
 */
@Injectable()
export class StockService {
  constructor(private readonly dataSource: DataSource) {}

  receive(input: PostInput): Promise<StockDocument> {
    return this.post(this.fromLines(DocumentType.RECEIPT, input, +1));
  }

  issue(input: PostInput): Promise<StockDocument> {
    return this.post(this.fromLines(DocumentType.ISSUE, input, -1));
  }

  dispose(input: PostInput): Promise<StockDocument> {
    if (!input.note?.trim()) throw new DomainError('VALIDATION_FAILED', 'Xuất hủy phải ghi lý do');
    return this.post(this.fromLines(DocumentType.DISPOSAL, input, -1));
  }

  /** Lập phiếu ngược lại phiếu gốc. Phiếu gốc giữ nguyên trong lịch sử (BR-07). */
  async reverse({
    documentId,
    note,
    userId,
    idempotencyKey,
  }: ReverseInput): Promise<StockDocument> {
    const original = await this.dataSource.manager.findOneBy(StockDocument, { id: documentId });
    if (!original) throw new DomainError('NOT_FOUND', 'Không có phiếu này');
    if (original.type === DocumentType.REVERSAL) {
      throw new DomainError('VALIDATION_FAILED', 'Phiếu đảo không đảo tiếp được');
    }
    const movements = await this.dataSource.manager.findBy(StockMovement, { documentId });
    return this.post({
      type: DocumentType.REVERSAL,
      warehouseId: original.warehouseId,
      note: note?.trim() || null,
      reversesId: original.id,
      userId,
      idempotencyKey,
      changes: movements.map((m) => ({ lotId: m.lotId, delta: -m.quantity })),
    });
  }

  private fromLines(type: DocumentType, input: PostInput, sign: 1 | -1): NewDocument {
    const lotIds = new Set(input.lines.map((line) => line.lotId));
    if (lotIds.size !== input.lines.length) {
      throw new DomainError('VALIDATION_FAILED', 'Một lô chỉ được có một dòng trong phiếu');
    }
    return {
      type,
      warehouseId: input.warehouseId,
      note: input.note?.trim() || null,
      reversesId: null,
      userId: input.userId,
      idempotencyKey: input.idempotencyKey,
      changes: input.lines.map(({ lotId, quantity }) => ({ lotId, delta: sign * quantity })),
    };
  }

  private async post(input: NewDocument): Promise<StockDocument> {
    // Mọi phiếu khóa lô theo cùng một thứ tự, nên hai phiếu không thể chờ khóa chéo nhau.
    const changes = [...input.changes].sort((a, b) => (a.lotId < b.lotId ? -1 : 1));
    const requestHash = hashRequest({ ...input, changes });
    const warehouse = await this.dataSource.manager.findOneBy(Warehouse, { id: input.warehouseId });
    if (!warehouse) throw new DomainError('NOT_FOUND', 'Không có kho này');

    try {
      return await this.dataSource.transaction(async (manager) => {
        const document = await this.insertDocument(manager, input, requestHash);
        if (!warehouse.isActive) {
          throw new DomainError('INACTIVE', `Kho ${warehouse.code} đã ngừng dùng`);
        }
        const lots = await this.checkLots(manager, input.type, changes);
        const balances = await this.lockBalances(manager, input.warehouseId, changes);
        this.checkStock(changes, balances, lots);
        await this.applyChanges(manager, document, changes, balances);
        await emitEvent(manager, 'stock.posted', {
          documentId: document.id,
          day: businessDay(document.createdAt),
          warehouseId: input.warehouseId,
          productIds: [...new Set([...lots.values()].map((lot) => lot.productId))],
          movements: changes.map(({ lotId, delta }) => ({
            productId: lots.get(lotId)!.productId,
            quantity: delta,
          })),
        });
        return document;
      });
    } catch (error) {
      const constraint = violatedUnique(error);
      if (constraint === IDEMPOTENCY_CONSTRAINT) return this.replay(input, requestHash);
      if (constraint === REVERSED_ONCE_CONSTRAINT) {
        // Gửi lại đúng yêu cầu đảo cũ thì trả phiếu cũ, còn lại là đảo lần hai.
        const previous = await this.findByKey(input);
        if (previous?.requestHash === requestHash) return previous;
        throw new DomainError('ALREADY_REVERSED', 'Phiếu này đã được đảo');
      }
      throw error;
    }
  }

  /**
   * Ghi phiếu trước tiên để giữ chỗ cho khóa chống trùng. Yêu cầu thứ hai có cùng khóa sẽ
   * dừng ở đây chờ yêu cầu đầu, rồi nhận lỗi UNIQUE khi yêu cầu đầu đã commit.
   */
  private async insertDocument(
    manager: EntityManager,
    input: NewDocument,
    requestHash: string,
  ): Promise<StockDocument> {
    const { identifiers } = await manager.insert(StockDocument, {
      type: input.type,
      warehouseId: input.warehouseId,
      note: input.note,
      reversesId: input.reversesId,
      idempotencyKey: input.idempotencyKey,
      requestHash,
      createdBy: input.userId,
    });
    return manager.findOneByOrFail(StockDocument, { id: identifiers[0].id as string });
  }

  private async checkLots(
    manager: EntityManager,
    type: DocumentType,
    changes: StockChange[],
  ): Promise<Map<string, Lot>> {
    const found = await manager.find(Lot, {
      where: { id: In(changes.map((change) => change.lotId)) },
      relations: { product: true },
    });
    const lots = new Map(found.map((lot) => [lot.id, lot]));
    const missing = changes.filter((change) => !lots.has(change.lotId));
    if (missing.length) {
      throw new DomainError(
        'NOT_FOUND',
        'Có lô không tồn tại',
        missing.map(({ lotId }) => ({ lotId })),
      );
    }

    if (type === DocumentType.RECEIPT) {
      const inactive = found.find((lot) => !lot.product.isActive);
      if (inactive) {
        throw new DomainError('INACTIVE', `Sản phẩm ${inactive.product.sku} đã ngừng dùng`);
      }
    }
    if (type === DocumentType.ISSUE) {
      const today = businessDay();
      const expired = found.filter((lot) => lot.expiresOn !== null && lot.expiresOn < today);
      if (expired.length) {
        throw new DomainError(
          'LOT_EXPIRED',
          `Lô ${expired.map((lot) => lot.lotCode).join(', ')} đã hết hạn`,
          expired.map((lot) => ({ lotId: lot.id, expiresOn: lot.expiresOn })),
        );
      }
    }
    return lots;
  }

  /**
   * Khóa các dòng tồn bằng SELECT ... FOR UPDATE. Người đến sau dừng ở câu lệnh này, và khi
   * được chạy tiếp thì PostgreSQL đọc lại số tồn mới nhất. Vì vậy phải khóa TRƯỚC khi kiểm tra.
   */
  private async lockBalances(
    manager: EntityManager,
    warehouseId: string,
    changes: StockChange[],
  ): Promise<Map<string, number>> {
    const incoming = changes.filter((change) => change.delta > 0);
    if (incoming.length) {
      // Lô lần đầu vào kho chưa có dòng tồn để khóa, nên tạo dòng 0 trước.
      await manager
        .createQueryBuilder()
        .insert()
        .into(StockBalance)
        .values(incoming.map(({ lotId }) => ({ warehouseId, lotId, quantity: 0 })))
        .orIgnore()
        .execute();
    }
    const rows = await manager.find(StockBalance, {
      where: { warehouseId, lotId: In(changes.map((change) => change.lotId)) },
      order: { lotId: 'ASC' },
      lock: { mode: 'pessimistic_write' },
    });
    return new Map(rows.map((row) => [row.lotId, row.quantity]));
  }

  private checkStock(
    changes: StockChange[],
    balances: Map<string, number>,
    lots: Map<string, Lot>,
  ): void {
    const shortages = changes
      .map(({ lotId, delta }) => ({
        lotId,
        lotCode: lots.get(lotId)!.lotCode,
        requested: -delta,
        available: balances.get(lotId) ?? 0,
      }))
      .filter((line) => line.requested > line.available);
    if (shortages.length) {
      const summary = shortages.map((s) => `lô ${s.lotCode} còn ${s.available}`).join(', ');
      throw new DomainError('INSUFFICIENT_STOCK', `Không đủ hàng: ${summary}`, shortages);
    }
  }

  private async applyChanges(
    manager: EntityManager,
    document: StockDocument,
    changes: StockChange[],
    balances: Map<string, number>,
  ): Promise<void> {
    const { warehouseId, createdAt } = document;
    const movements = changes.map(({ lotId, delta }) => ({
      documentId: document.id,
      warehouseId,
      lotId,
      quantity: delta,
      balanceAfter: (balances.get(lotId) ?? 0) + delta,
      createdAt,
    }));
    for (const { lotId, balanceAfter } of movements) {
      await manager.update(StockBalance, { warehouseId, lotId }, { quantity: balanceAfter });
    }
    await manager.createQueryBuilder().insert().into(StockMovement).values(movements).execute();
  }

  private async replay(input: NewDocument, requestHash: string): Promise<StockDocument> {
    const previous = await this.findByKey(input);
    if (previous?.requestHash === requestHash) return previous;
    throw new DomainError(
      'IDEMPOTENCY_KEY_REUSED',
      'Khóa chống trùng đã dùng cho một phiếu có nội dung khác',
    );
  }

  private findByKey({ userId, idempotencyKey }: NewDocument): Promise<StockDocument | null> {
    return this.dataSource.manager.findOneBy(StockDocument, { createdBy: userId, idempotencyKey });
  }
}

function hashRequest({ type, warehouseId, note, reversesId, changes }: NewDocument): string {
  const content = [type, warehouseId, note, reversesId, changes.map((c) => [c.lotId, c.delta])];
  return createHash('sha256').update(JSON.stringify(content)).digest('hex');
}
