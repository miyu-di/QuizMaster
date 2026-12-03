import { createAsyncThunk } from '@reduxjs/toolkit';
import { api } from '../../api/instance';
import { getErrorMessage } from '../../api/getErrorMessage';
import type { AuthResponse, LoginPayload, RegisterPayload, UpdateProfilePayload, User } from '../../types/auth';

const normalizeUser = (data: AuthResponse): User => ('user' in data ? data.user : data);

export const register = createAsyncThunk<User, RegisterPayload, { rejectValue: string }>(
  'auth/register',
  async (credentials, thunkAPI) => {
    try {
      const { data } = await api.post<AuthResponse>('/auth/register', credentials);
      return normalizeUser(data);
    } catch (error) {
      return thunkAPI.rejectWithValue(getErrorMessage(error));
    }
  },
);

export const login = createAsyncThunk<User, LoginPayload, { rejectValue: string }>(
  'auth/login',
  async (credentials, thunkAPI) => {
    try {
      const { data } = await api.post<AuthResponse>('/auth/login', credentials);
      return normalizeUser(data);
    } catch (error) {
      return thunkAPI.rejectWithValue(getErrorMessage(error));
    }
  },
);

export const logout = createAsyncThunk<void, void, { rejectValue: string }>(
  'auth/logout',
  async (_, thunkAPI) => {
    try {
      await api.post('/auth/logout');
    } catch (error) {
      return thunkAPI.rejectWithValue(getErrorMessage(error));
    }
  },
);

export const refreshUser = createAsyncThunk<User, void, { rejectValue: string }>(
  'auth/refreshUser',
  async (_, thunkAPI) => {
    try {
      const { data } = await api.get<AuthResponse>('/users/current');
      return normalizeUser(data);
    } catch (error) {
      return thunkAPI.rejectWithValue(getErrorMessage(error));
    }
  },
);

export const updateProfile = createAsyncThunk<User, UpdateProfilePayload, { rejectValue: string }>(
  'auth/updateProfile',
  async ({ name, avatarFile }, thunkAPI) => {
    if (name === undefined && !avatarFile) {
      return thunkAPI.rejectWithValue('Nothing to update');
    }

    try {
      let user: User | null = null;

      if (avatarFile) {
        const formData = new FormData();
        formData.append('avatar', avatarFile);
        const { data } = await api.post<AuthResponse>('/users/avatar', formData);
        user = normalizeUser(data);
      }

      if (name !== undefined) {
        const { data } = await api.patch<AuthResponse>('/users', { name });
        user = normalizeUser(data);
      }

      return user as User;
    } catch (error) {
      return thunkAPI.rejectWithValue(getErrorMessage(error));
    }
  },
);