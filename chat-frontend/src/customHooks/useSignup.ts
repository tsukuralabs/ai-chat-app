
import { useState } from 'react';
import { ENDPOINTS } from '../api/endpoint';
import type { AuthResponse, SignupPayload } from '../types/auth';

export const useSignup = () => {
    const [loading, setLoading] = useState(false);

    const signup = async (payload: SignupPayload): Promise<AuthResponse> => {
        setLoading(true);

        try {
            const response = await fetch(ENDPOINTS.SIGNUP, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify(payload),
            });

            const data = await response.json().catch(() => ({}));

            if (!response.ok) {
                throw new Error(data.message || 'Signup failed.');
            }

            return data as AuthResponse;
        } finally {
            setLoading(false);
        }
    };

    return { signup, loading };
};
