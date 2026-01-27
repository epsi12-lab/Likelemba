import { User } from './user.entity';
import { Tontine } from './tontine.entity';
export declare enum MembershipRole {
    ADMIN = "ADMIN",
    MEMBER = "MEMBER"
}
export declare class Membership {
    id: string;
    tontine_id: string;
    tontine: Tontine;
    user_id: string;
    user: User;
    role: MembershipRole;
    position: number;
    is_active: boolean;
    created_at: Date;
    updated_at: Date;
}
