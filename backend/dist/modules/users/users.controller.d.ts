import { UsersService } from './users.service';
export declare class UsersController {
    private usersService;
    constructor(usersService: UsersService);
    getMe(req: any): Promise<import("../../common/entities/user.entity").User>;
    updateMe(req: any, updateData: {
        full_name?: string;
        profile_photo_url?: string;
    }): Promise<import("../../common/entities/user.entity").User>;
}
