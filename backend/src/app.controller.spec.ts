import { Test, TestingModule } from '@nestjs/testing';
import { ServiceUnavailableException } from '@nestjs/common';
import { DataSource } from 'typeorm';
import { AppController } from './app.controller';
import { AppService } from './app.service';

describe('AppController', () => {
  let appController: AppController;
  const dataSource = { query: jest.fn() };

  beforeEach(async () => {
    dataSource.query.mockReset();
    const app: TestingModule = await Test.createTestingModule({
      controllers: [AppController],
      providers: [AppService, { provide: DataSource, useValue: dataSource }],
    }).compile();

    appController = app.get<AppController>(AppController);
  });

  describe('health', () => {
    it('renvoie ok quand la base répond', async () => {
      dataSource.query.mockResolvedValue([{ '?column?': 1 }]);
      const health = await appController.getHealth();
      expect(health.status).toBe('ok');
      expect(health.database).toBe('up');
    });

    it('renvoie 503 quand la base ne répond pas', async () => {
      dataSource.query.mockRejectedValue(new Error('connexion refusée'));
      await expect(appController.getHealth()).rejects.toBeInstanceOf(
        ServiceUnavailableException,
      );
    });
  });
});
