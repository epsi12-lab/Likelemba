import {
  ArgumentsHost,
  Catch,
  ExceptionFilter,
  HttpStatus,
} from '@nestjs/common';
import type { Response } from 'express';
import { StorageUnavailableError } from './file-storage';

/** Une panne du stockage devient un 503 explicite, sans détail technique. */
@Catch(StorageUnavailableError)
export class StorageUnavailableFilter implements ExceptionFilter {
  catch(_error: StorageUnavailableError, host: ArgumentsHost) {
    host
      .switchToHttp()
      .getResponse<Response>()
      .status(HttpStatus.SERVICE_UNAVAILABLE)
      .json({
        statusCode: HttpStatus.SERVICE_UNAVAILABLE,
        message: 'Stockage des photos indisponible, réessayez plus tard',
      });
  }
}
