export interface JwtPayload {
  sub: string;
  email?: string;
  phone?: string;
  role: string;
}

export interface AuthenticatedUser {
  userId: string;
  email?: string;
  phone?: string;
  name?: string;
  role: string;
}
