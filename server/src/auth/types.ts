import { AccountState } from './account-state';

export interface User {
  id: string;
  email: string;
  password_hash: string;
  email_verified: boolean;
  status: AccountState;
  created_at: Date;
  updated_at: Date;
}

export type SafeUser = Omit<User, 'password_hash'>;

export interface RegisterUserDTO {
  email: string;
  password: string;
}

export interface LoginUserDTO {
  email: string;
  password: string;
}

export interface ActivateAccountDTO {
  token: string;
}
