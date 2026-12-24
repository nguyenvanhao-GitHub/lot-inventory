import {
  Body,
  Controller,
  createParamDecorator,
  ExecutionContext,
  Get,
  Param,
  ParseUUIDPipe,
  Post,
  Query,
} from '@nestjs/common';
import { Request } from 'express';
import { CurrentUser, ManagerOnly, User } from '../auth/auth.decorators';
import { DomainError } from '../common/domain-error';
import { StockQueryService } from './stock-query.service';
import { DocumentsQuery, PostStockDto, ReverseDto, StockQuery, SuggestionQuery } from './stock.dto';
import { StockService } from './stock.service';

/** Mỗi lần bấm "Lập phiếu" client tạo một khóa, và gửi lại đúng khóa đó khi mạng lỗi (BR-08). */
const IdempotencyKey = createParamDecorator((_: unknown, context: ExecutionContext) => {
  const key = context.switchToHttp().getRequest<Request>().header('idempotency-key');
  if (!key || !/^[\w-]{8,64}$/.test(key)) {
    throw new DomainError('VALIDATION_FAILED', 'Thiếu header Idempotency-Key (8 đến 64 ký tự)');
  }
  return key;
});

@Controller()
export class StockController {
  constructor(
    private readonly stock: StockService,
    private readonly queries: StockQueryService,
  ) {}

  @Get('stock')
  list(@Query() query: StockQuery) {
    return this.queries.listStock(query);
  }

  @Get('stock/suggestions')
  suggest(@Query() query: SuggestionQuery) {
    return this.queries.suggest(query);
  }

  @Get('lots/:id/movements')
  history(@Param('id', ParseUUIDPipe) id: string) {
    return this.queries.lotHistory(id);
  }

  @Get('documents')
  documents(@Query() query: DocumentsQuery) {
    return this.queries.listDocuments(query);
  }

  @Get('documents/:id')
  document(@Param('id', ParseUUIDPipe) id: string) {
    return this.queries.getDocument(id);
  }

  @Post('receipts')
  async receive(
    @Body() body: PostStockDto,
    @User() user: CurrentUser,
    @IdempotencyKey() idempotencyKey: string,
  ) {
    const { id } = await this.stock.receive({ ...body, userId: user.id, idempotencyKey });
    return this.queries.getDocument(id);
  }

  @Post('issues')
  async issue(
    @Body() body: PostStockDto,
    @User() user: CurrentUser,
    @IdempotencyKey() idempotencyKey: string,
  ) {
    const { id } = await this.stock.issue({ ...body, userId: user.id, idempotencyKey });
    return this.queries.getDocument(id);
  }

  @ManagerOnly()
  @Post('disposals')
  async dispose(
    @Body() body: PostStockDto,
    @User() user: CurrentUser,
    @IdempotencyKey() idempotencyKey: string,
  ) {
    const { id } = await this.stock.dispose({ ...body, userId: user.id, idempotencyKey });
    return this.queries.getDocument(id);
  }

  @ManagerOnly()
  @Post('documents/:id/reverse')
  async reverse(
    @Param('id', ParseUUIDPipe) documentId: string,
    @Body() body: ReverseDto,
    @User() user: CurrentUser,
    @IdempotencyKey() idempotencyKey: string,
  ) {
    const { id } = await this.stock.reverse({
      ...body,
      documentId,
      userId: user.id,
      idempotencyKey,
    });
    return this.queries.getDocument(id);
  }
}
