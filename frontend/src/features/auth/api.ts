import { apiRequest } from "../../lib/api/client";
import type { LoginResponse, User } from "../../lib/api/types";

export async function loginUser(payload: {
  email: string;
  password: string;
}): Promise<LoginResponse> {
  return apiRequest<LoginResponse>("/auth/login", {
    method: "POST",
    body: JSON.stringify(payload),
    skipUnauthorizedCallback: true,
  });
}

export async function registerUser(payload: {
  name: string;
  email: string;
  password: string;
}): Promise<User> {
  return apiRequest<User>("/auth/register", {
    method: "POST",
    body: JSON.stringify(payload),
    skipUnauthorizedCallback: true,
  });
}
