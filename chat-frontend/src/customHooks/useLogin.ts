
import { useState } from 'react';
import { ENDPOINTS } from '../api/endpoint';
import type { AuthResponse, LoginPayload } from '../types/auth';

export const useLogin = () => {
    const [loading, setLoading] = useState(false);

    const login = async (payload: LoginPayload): Promise<AuthResponse> => {
        setLoading(true);

        try {
            const response = await fetch(ENDPOINTS.LOGIN, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify(payload),
            });

            const data = await response.json().catch(() => ({}));

            if (!response.ok) {
                throw new Error(data.message || 'Login failed.');
            }

            return data as AuthResponse;
        } finally {
            setLoading(false);
        }
    };

    return { login, loading };
};
