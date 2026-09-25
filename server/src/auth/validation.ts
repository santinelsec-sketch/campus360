import { v } from '../utils/validation';

export const registerSchema = v.object({
  email: v.string().email().max(255),
  password: v.string().min(8).max(100),
});

export const loginSchema = v.object({
  email: v.string().email().max(255),
  password: v.string().min(1).max(100),
});

export const activateTokenSchema = v.object({
  token: v.string().min(10).max(128),
});
