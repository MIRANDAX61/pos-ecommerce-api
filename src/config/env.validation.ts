
import Joi from 'joi';

export type NodeEnv = 'development' | 'production' | 'test';

export interface EnvVars {
  NODE_ENV: NodeEnv;
  PORT: number;
  DATABASE_URL: string;
  JWT_SECRET: string;
  APP_DATABASE_URL: string;
  MOCKPAY_SECRET_KEY: string;
  MOCKPAY_PUBLIC_KEY: string;
}

export const envValidationSchema = Joi.object<EnvVars, true>({
  NODE_ENV: Joi.string()
    .valid('development', 'production', 'test')
    .default('development'),

  PORT: Joi.number().port().default(3000),

  DATABASE_URL: Joi.string()
    .uri({ scheme: ['postgres', 'postgresql'] })
    .required(),

  JWT_SECRET: Joi.string().min(32).required(),

  APP_DATABASE_URL: Joi.string()
  .uri({ scheme: ['postgres', 'postgresql'] })
  .required(),

  MOCKPAY_SECRET_KEY: Joi.string().required(),
  MOCKPAY_PUBLIC_KEY: Joi.string().required(),
});

export const envValidationOptions = {
  libraryOptions: {
    abortEarly: false,
    allowUnknown: true,
    convert: true,
  },
};
