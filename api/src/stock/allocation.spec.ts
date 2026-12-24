import { allocate, AvailableLot } from './allocation';

const lot = (lotCode: string, expiresOn: string | null, available: number): AvailableLot => ({
  lotId: lotCode,
  lotCode,
  expiresOn,
  available,
});

const taken = (lots: AvailableLot[], needed: number) => {
  const { lines, shortage } = allocate(lots, needed);
  return { lines: lines.map((l) => [l.lotCode, l.quantity]), shortage };
};

describe('Gợi ý lô (FR-07, BR-05)', () => {
  it('lấy lô gần hết hạn trước, thiếu thì lấy sang lô sau', () => {
    const lots = [lot('B', '2027-03-01', 20), lot('A', '2027-01-15', 10)];
    expect(taken(lots, 15)).toEqual({
      lines: [
        ['A', 10],
        ['B', 5],
      ],
      shortage: 0,
    });
  });

  it('lô không có hạn đứng cuối', () => {
    const lots = [lot('KHONG-HAN', null, 5), lot('A', '2030-01-01', 5)];
    expect(taken(lots, 6)).toEqual({
      lines: [
        ['A', 5],
        ['KHONG-HAN', 1],
      ],
      shortage: 0,
    });
  });

  it('báo số còn thiếu', () => {
    expect(taken([lot('A', null, 3)], 10)).toEqual({ lines: [['A', 3]], shortage: 7 });
    expect(taken([], 1)).toEqual({ lines: [], shortage: 1 });
  });
});
