import { rebuildDailyFlows } from '../reports/daily-flows';
import { runCommand } from './run-command';

runCommand(async (dataSource) => {
  await rebuildDailyFlows(dataSource);
  console.log('Đã tính lại số liệu ngày từ sổ.');
});
