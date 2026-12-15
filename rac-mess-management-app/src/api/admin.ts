const API_URL = process.env.EXPO_PUBLIC_API_URL;

export type User = {
  id: string;
  username: string;
  name: string;
  phone: string | null;
  role: "admin" | "user" | "driver";
  location_id: string | null;
  battalion: string | null;
  bus: string | null;
  is_active: boolean;
};

type CreateUserData = {
  username: string;
  password: string;
  name: string;
  phone: string;
  role: "user" | "driver";
  bus: string | null;
};

export class UnauthorizedError extends Error {
  constructor() {
    super("Unauthorized");
    this.name = "UnauthorizedError";
  }
}


export type UpdateUserData = {
    username?: string;
    name?: string;
    phone?: string | null;
    role?: "user" | "driver";
    bus?: string | null;
    password?: string;
};

export async function getUser(
    accessToken: string,
    userId: string
): Promise<User> {
    const response = await fetch(`${API_URL}/admin/users/${userId}`, {
        method: "GET",
        headers: {
            Authorization: `Bearer ${accessToken}`,
        },
    });

    if (response.status === 401) {
        throw new UnauthorizedError();
    }

    if (!response.ok) {
        const error = await response.json();
        throw new Error(error.detail || "Failed to fetch user.");
    }

    return response.json();
}

export async function updateUser(
    accessToken: string,
    userId: string,
    data: UpdateUserData
): Promise<User> {
    const response = await fetch(`${API_URL}/admin/users/${userId}`, {
        method: "PATCH",
        headers: {
            "Content-Type": "application/json",
            Authorization: `Bearer ${accessToken}`,
        },
        body: JSON.stringify(data),
    });

    if (response.status === 401) {
        throw new UnauthorizedError();
    }

    if (!response.ok) {
        const error = await response.json();
        throw new Error(error.detail || "Failed to update user.");
    }

    return response.json();
}


export async function createUser(
  accessToken: string,
  data: CreateUserData
) {
  const response = await fetch(`${API_URL}/admin/users`, {
    method: "POST",
    headers: {
      Accept: "*/*",
      "Content-Type": "application/json",
      Authorization: `Bearer ${accessToken}`,
    },
    body: JSON.stringify({
      username: data.username,
      password: data.password,
      name: data.name,
      phone: data.phone,
      role: data.role,
      location_id: null,
      bus: data.bus,
    }),
  });

  if (response.status === 401) {
    throw new UnauthorizedError();
  }

  if (!response.ok) {
    const errorData = await response.json().catch(() => null);

    throw new Error(
      typeof errorData?.detail === "string"
        ? errorData.detail
        : "Failed to create user"
    );
  }

  return response.json();
}

export async function getBattalionUsers(
  accessToken: string
): Promise<User[]> {
  const response = await fetch(`${API_URL}/users/battalion`, {
    method: "GET",
    headers: {
      Accept: "*/*",
      Authorization: `Bearer ${accessToken}`,
    },
  });

  if (response.status === 401) {
    throw new UnauthorizedError();
  }

  if (!response.ok) {
    const errorData = await response.json().catch(() => null);

    throw new Error(
      typeof errorData?.detail === "string"
        ? errorData.detail
        : "Failed to load users"
    );
  }

  return response.json();
}