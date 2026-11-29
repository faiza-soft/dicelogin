export interface RegisterInput {
  name?: string;
  email: string;
  password: string;
}

export interface LoginInput {
  email: string;
  password: string;
}

export interface JwtPayloadWithId {
  id: string;
  iat?: number;
  exp?: number;
}

export interface AuthUserResponse {
  id: string;
  name: string | null;
  email: string;
  role: "USER" | "SUPER_ADMIN";
  isVerified?: boolean;
}

export interface AuthResponse {
  success: boolean;
  accessToken: string;
  refreshToken: string;
  user: AuthUserResponse;
}