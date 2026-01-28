import { Repository } from 'typeorm';
import { User } from '../../common/entities/user.entity';
export declare class UsersService {
    private userRepository;
    constructor(userRepository: Repository<User>);
    findOne(id: string): Promise<User>;
    updateProfile(id: string, updateData: {
        full_name?: string;
        profile_photo_url?: string;
    }): Promise<User>;
}
