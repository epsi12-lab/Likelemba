import { Injectable } from '@nestjs/common';
import { DataSource } from 'typeorm';

export interface HealthStatus {
  status: 'ok' | 'degraded';
  database: 'up' | 'down';
  version: string;
  timestamp: string;
}

@Injectable()
export class AppService {
  constructor(private readonly dataSource: DataSource) {}

  /**
   * État de santé utilisé par l'hébergeur (health check) et par la
   * supervision. Ne renvoie aucune donnée personnelle ni détail d'erreur.
   */
  async getHealth(): Promise<HealthStatus> {
    let database: HealthStatus['database'] = 'up';
    try {
      await this.dataSource.query('SELECT 1');
    } catch {
      database = 'down';
    }
    return {
      status: database === 'up' ? 'ok' : 'degraded',
      database,
      version: process.env.npm_package_version ?? 'unknown',
      timestamp: new Date().toISOString(),
    };
  }
}
