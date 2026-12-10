
export interface SignupPayload {
    fullName: string;
    emailId: string;
    phoneNumber: string;
    password: string;
}

export interface LoginPayload {
    emailId: string;
    password: string;
}

export interface AuthResponse {
    success: boolean;
    message: string;
    token: string;
    user?: {
        id: number | string;
        fullName: string;
        emailId: string;
    };
}
