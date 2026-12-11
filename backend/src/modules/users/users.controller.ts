import {
  Body,
  Controller,
  Delete,
  Get,
  Header,
  HttpCode,
  Param,
  ParseUUIDPipe,
  Patch,
  Put,
  StreamableFile,
  UploadedFile,
  UseGuards,
  UseInterceptors,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { MAX_UPLOAD_BYTES } from '../storage/image.service';
import { AuthGuard } from '@nestjs/passport';
import { UsersService } from './users.service';
import { AuthService } from '../auth/auth.service';
import { ChangePinDto } from '../auth/dto/auth.dto';
import { UpdateProfileDto } from './dto/update-profile.dto';
import { DeleteAccountDto } from './dto/delete-account.dto';
import {
  type AuthUser,
  CurrentUser,
} from '../../common/decorators/current-user.decorator';

@Controller('users')
@UseGuards(AuthGuard('jwt'))
export class UsersController {
  constructor(
    private readonly usersService: UsersService,
    private readonly authService: AuthService,
  ) {}

  @Get('me')
  getMe(@CurrentUser() user: AuthUser) {
    return this.usersService.me(user.userId);
  }

  /**
   * Suppression définitive du compte, confirmée par le PIN. Refusée tant que
   * l'utilisateur participe à une tontine en attente ou en cours.
   */
  @Delete('me')
  @HttpCode(204)
  async deleteMe(@CurrentUser() user: AuthUser, @Body() dto: DeleteAccountDto) {
    await this.authService.confirmPin(user.userId, dto.pin);
    await this.usersService.deleteAccount(user.userId);
  }

  @Patch('me')
  updateMe(@CurrentUser() user: AuthUser, @Body() dto: UpdateProfileDto) {
    return this.usersService.updateProfile(user.userId, dto);
  }

  /** Nouvelle photo de profil (champ multipart « file »). */
  @Put('me/avatar')
  @UseInterceptors(
    FileInterceptor('file', {
      limits: { fileSize: MAX_UPLOAD_BYTES, files: 1 },
    }),
  )
  setAvatar(
    @CurrentUser() user: AuthUser,
    @UploadedFile() file: Express.Multer.File | undefined,
  ) {
    return this.usersService.setAvatar(user.userId, file?.buffer);
  }

  @Delete('me/avatar')
  removeAvatar(@CurrentUser() user: AuthUser) {
    return this.usersService.removeAvatar(user.userId);
  }

  /**
   * Photo d'un membre, relayée par l'API (jamais de lien public). L'app la
   * met en cache selon avatar_key, qui change à chaque nouvelle photo.
   */
  @Get(':id/avatar')
  @Header('Cache-Control', 'private, max-age=86400')
  async avatar(
    @Param('id', ParseUUIDPipe) id: string,
    @CurrentUser() user: AuthUser,
  ) {
    const { data } = await this.usersService.getAvatar(user.userId, id);
    return new StreamableFile(data, { type: 'image/webp' });
  }

  /** Renvoie un nouveau jeton : les autres sessions sont déconnectées. */
  @Patch('update-pin')
  updatePin(@CurrentUser() user: AuthUser, @Body() dto: ChangePinDto) {
    return this.authService.changePin(user.userId, dto);
  }
}
