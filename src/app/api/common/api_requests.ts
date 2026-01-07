import axios, { AxiosRequestConfig, AxiosResponse, InternalAxiosRequestConfig } from "axios";
import { signOut, getSession } from 'next-auth/react';
import { auth } from "@/config/firebase"; 

const API_BASE_URL = process.env.NEXT_PUBLIC_API_URL;

export interface PaginatedResponse<T> {
  content: T[];
  pageable: {
    pageNumber: number;
    pageSize: number;
    sort: {
      empty: boolean;
      sorted: boolean;
      unsorted: boolean;
    };
    offset: number;
    paged: boolean;
    unpaged: boolean;
  };
  last: boolean;
  totalPages: number;
  totalElements: number;
  size: number;
  number: number;
  sort: {
    empty: boolean;
    sorted: boolean;
    unsorted: boolean;
  };
  first: boolean;
  numberOfElements: number;
  empty: boolean;
}

export const api = axios.create({
  baseURL: API_BASE_URL,
  headers: {
    "Content-Type": "application/json",
  },
});

api.interceptors.request.use(async (config: InternalAxiosRequestConfig) => {
  let token: string | null | undefined = null;

  if (auth.currentUser) {
    token = await auth.currentUser.getIdToken();
  } else {
    const session = await getSession();
    token = session?.user?.accessToken;
  }

  if (token) {
    config.headers.Authorization = `Bearer ${token}`;
  }

  return config;
}, (error) => {
  return Promise.reject(error);
});

api.interceptors.response.use(
  (response) => response,
  async (error) => {
    if (axios.isAxiosError(error) && error.response) {
      if (error.response.status === 401) {
        if (typeof window !== 'undefined') {
          const callbackUrl = `${window.location.origin}/login`;
          await signOut({ callbackUrl, redirect: true });
        }
      }
    }
    return Promise.reject(error);
  }
);

type RequestParams = Record<string, string | number | boolean | undefined | null>;
type RequestData = Record<string, unknown> | FormData | unknown;
type HttpMethod = "get" | "post" | "put" | "delete" | "patch";

export const request = async <T = unknown>(
  method: HttpMethod,
  url: string,
  data: RequestData = {},
  params: RequestParams = {},
  config?: AxiosRequestConfig
): Promise<T> => {
  try {
    const response: AxiosResponse<T> = await api.request({
      method,
      url,
      data,
      params,
      ...config,
    });
    return response.data;
  } catch (error: unknown) {
    if (axios.isAxiosError(error)) {
      if (error.response) {
        throw error.response.data;
      }
      if (error.request) {
        throw new Error("Erro de rede: Não foi possível obter uma resposta do servidor.");
      }
    }
    throw new Error(`Erro desconhecido: ${String(error)}`);
  }
};

// Helpers de métodos HTTP com tipagem genérica
export const getMethod = async <T>(url: string, params: RequestParams = {}, headers?: Record<string, string>): Promise<T> => {
  return request<T>("get", url, {}, params, { headers });
};

export const postMethod = async <T, D = RequestData>(url: string, data: D = {} as D, headers?: Record<string, string>): Promise<T> => {
  return request<T>("post", url, data, {}, { headers });
};

export const putMethod = async <T, D = RequestData>(url: string, data: D = {} as D, headers?: Record<string, string>): Promise<T> => {
  return request<T>("put", url, data, {}, { headers });
};

export const deleteMethod = async <T>(url: string, headers?: Record<string, string>): Promise<T> => {
  return request<T>("delete", url, {}, {}, { headers });
};

export const patchMethod = async <T, D = RequestData>(url: string, data: D = {} as D, headers?: Record<string, string>): Promise<T> => {
  return request<T>("patch", url, data, {}, { headers });
};