import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  Query,
  UploadedFile,
  UseGuards,
  UseInterceptors,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { MAX_UPLOAD_BYTES } from '../storage/image.service';
import { ProofsService } from './proofs.service';
import { AuthGuard } from '@nestjs/passport';
import {
  type AuthUser,
  CurrentUser,
} from '../../common/decorators/current-user.decorator';
import { DeclarationsService } from './declarations.service';
import {
  CommentDto,
  CreateDeclarationDto,
  ReasonDto,
  UpdateDeclarationDto,
} from './dto/declaration.dto';

/** Tour : tableau des versements, déclaration, réception, clôture. */
@Controller('cycles')
@UseGuards(AuthGuard('jwt'))
export class CycleDeclarationsController {
  constructor(private readonly service: DeclarationsService) {}

  @Get(':id/board')
  board(@Param('id', ParseUUIDPipe) id: string, @CurrentUser() user: AuthUser) {
    return this.service.board(id, user.userId);
  }

  @Post(':id/declarations')
  declare(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: CreateDeclarationDto,
    @CurrentUser() user: AuthUser,
  ) {
    return this.service.create(id, user.userId, dto);
  }

  @Post(':id/confirm-receipt')
  @HttpCode(HttpStatus.OK)
  confirmReceipt(
    @Param('id', ParseUUIDPipe) id: string,
    @CurrentUser() user: AuthUser,
  ) {
    return this.service.confirmReceipt(id, user.userId);
  }

  @Post(':id/close')
  @HttpCode(HttpStatus.OK)
  close(@Param('id', ParseUUIDPipe) id: string, @CurrentUser() user: AuthUser) {
    return this.service.close(id, user.userId);
  }
}

/** Déclarations : lecture, correction, décisions, fil d'échanges. */
@Controller('declarations')
@UseGuards(AuthGuard('jwt'))
export class DeclarationsController {
  constructor(
    private readonly service: DeclarationsService,
    private readonly proofs: ProofsService,
  ) {}

  /** Joint une photo (champ multipart « file ») : JPEG, PNG ou WebP, 8 Mo au plus. */
  @Post(':id/proofs')
  @UseInterceptors(
    FileInterceptor('file', {
      limits: { fileSize: MAX_UPLOAD_BYTES, files: 1 },
    }),
  )
  addProof(
    @Param('id', ParseUUIDPipe) id: string,
    @UploadedFile() file: Express.Multer.File | undefined,
    @CurrentUser() user: AuthUser,
  ) {
    return this.proofs.add(id, user.userId, file?.buffer);
  }

  @Get(':id/proofs')
  listProofs(
    @Param('id', ParseUUIDPipe) id: string,
    @CurrentUser() user: AuthUser,
  ) {
    return this.proofs.list(id, user.userId);
  }

  @Delete(':id/proofs/:proofId')
  @HttpCode(HttpStatus.NO_CONTENT)
  removeProof(
    @Param('id', ParseUUIDPipe) id: string,
    @Param('proofId', ParseUUIDPipe) proofId: string,
    @CurrentUser() user: AuthUser,
  ) {
    return this.proofs.remove(id, proofId, user.userId);
  }

  @Get('mine')
  mine(
    @CurrentUser() user: AuthUser,
    @Query('page') page?: string,
    @Query('limit') limit?: string,
    @Query('year') year?: string,
  ) {
    return this.service.mine(user.userId, {
      page: page ? parseInt(page, 10) || undefined : undefined,
      limit: limit ? parseInt(limit, 10) || undefined : undefined,
      year: year ? parseInt(year, 10) || undefined : undefined,
    });
  }

  @Get('to-review')
  toReview(@CurrentUser() user: AuthUser) {
    return this.service.toReview(user.userId);
  }

  @Get(':id')
  findOne(
    @Param('id', ParseUUIDPipe) id: string,
    @CurrentUser() user: AuthUser,
  ) {
    return this.service.findOne(id, user.userId);
  }

  @Patch(':id')
  update(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdateDeclarationDto,
    @CurrentUser() user: AuthUser,
  ) {
    return this.service.update(id, user.userId, dto);
  }

  @Post(':id/validate')
  @HttpCode(HttpStatus.OK)
  validate(
    @Param('id', ParseUUIDPipe) id: string,
    @CurrentUser() user: AuthUser,
  ) {
    return this.service.validate(id, user.userId);
  }

  @Post(':id/refuse')
  @HttpCode(HttpStatus.OK)
  refuse(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: ReasonDto,
    @CurrentUser() user: AuthUser,
  ) {
    return this.service.refuse(id, user.userId, dto.reason);
  }

  @Post(':id/request-info')
  @HttpCode(HttpStatus.OK)
  requestInfo(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: ReasonDto,
    @CurrentUser() user: AuthUser,
  ) {
    return this.service.requestInfo(id, user.userId, dto.reason);
  }

  @Post(':id/dispute')
  @HttpCode(HttpStatus.OK)
  dispute(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: ReasonDto,
    @CurrentUser() user: AuthUser,
  ) {
    return this.service.dispute(id, user.userId, dto.reason);
  }

  @Get(':id/comments')
  comments(
    @Param('id', ParseUUIDPipe) id: string,
    @CurrentUser() user: AuthUser,
  ) {
    return this.service.listComments(id, user.userId);
  }

  @Post(':id/comments')
  comment(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: CommentDto,
    @CurrentUser() user: AuthUser,
  ) {
    return this.service.addComment(id, user.userId, dto.body);
  }
}
