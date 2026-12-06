import { z } from 'zod';

const EnvSchema = z.object({
  PORT: z.coerce.number().int().positive().default(3001),
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  MONGODB_URI: z.string().min(1).default('mongodb://127.0.0.1:27017/deadshot_oss'),
  JWT_SECRET: z.string().min(16).default('dev-only-secret-change-in-production-32chars'),
  GOOGLE_CLIENT_ID: z.string().default(''),
  CORS_ORIGIN: z.string().default('http://localhost:5173')
});

export type ServerEnv = z.infer<typeof EnvSchema>;

export function loadEnv(): ServerEnv {
  const parsed = EnvSchema.parse(process.env);
  if (parsed.NODE_ENV === 'production' && !parsed.GOOGLE_CLIENT_ID) {
    throw new Error('GOOGLE_CLIENT_ID must be set in production');
  }
  if (
    parsed.NODE_ENV === 'production' &&
    (!process.env.JWT_SECRET || parsed.JWT_SECRET === 'dev-only-secret-change-in-production-32chars')
  ) {
    throw new Error('JWT_SECRET must be set to a strong non-default value in production');
  }
  return parsed;
}
