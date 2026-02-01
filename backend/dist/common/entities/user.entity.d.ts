export declare class User {
    id: string;
    phone_number: string;
    full_name: string;
    pin_hash: string;
    trust_score: number;
    profile_photo_url: string;
    pin_attempts: number;
    lock_until: Date | null;
    created_at: Date;
    updated_at: Date;
}
