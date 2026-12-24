// Chạy trước mọi test. Đặt trước khi đọc .env, nên test không bao giờ dùng database thật.
process.env.TEST_DATABASE_URL ??= 'postgres://app:app@127.0.0.1:5440/lot_inventory_test';
process.env.DATABASE_URL = process.env.TEST_DATABASE_URL;
process.env.JWT_SECRET = 'khoa-chi-dung-trong-test';
process.env.DATABASE_POOL_SIZE = '20';
