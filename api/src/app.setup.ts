import { ValidationPipe } from '@nestjs/common';
import { NestExpressApplication } from '@nestjs/platform-express';
import cookieParser from 'cookie-parser';
import { ErrorFilter } from './common/error.filter';

/** Cấu hình chung cho ứng dụng thật và test, để test chạy đúng như thật. */
export function configureApp(app: NestExpressApplication): void {
  // Số proxy đứng trước API. Đúng số này thì req.ip mới là địa chỉ thật của người dùng.
  app.set('trust proxy', Number(process.env.TRUST_PROXY_HOPS ?? 0));
  app.disable('x-powered-by');
  app.setGlobalPrefix('api');
  app.use(cookieParser());
  // Bỏ trường lạ và báo lỗi, để client không gửi được trường không cho phép.
  app.useGlobalPipes(
    new ValidationPipe({ whitelist: true, forbidNonWhitelisted: true, transform: true }),
  );
  app.useGlobalFilters(new ErrorFilter());
}
