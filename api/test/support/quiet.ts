import { Logger } from '@nestjs/common';

// Kết nối lại và tin lỗi là chuyện các test này cố ý gây ra, nên không in log của ứng dụng.
Logger.overrideLogger(false);
