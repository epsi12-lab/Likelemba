import { NotFoundException } from '@nestjs/common';
import { CyclesService } from './cycles.service';
import {
  TontineStatus,
  SelectionMethod,
  Frequency,
} from '../../common/entities/tontine.entity';

describe('CyclesService.advanceCycle', () => {
  const baseTontine = {
    id: 'tontine-1',
    frequency: Frequency.WEEKLY,
    selection_method: SelectionMethod.FIXED,
    status: TontineStatus.ACTIVE,
  };

  const makeService = (overrides: {
    tontine?: any;
    memberships?: any[];
    pastCycles?: any[];
  }) => {
    const cycleRepository = {
      find: jest.fn().mockResolvedValue(overrides.pastCycles ?? []),
      create: jest.fn((data: any) => data),
      save: jest.fn((entity: any) =>
        Promise.resolve({ ...entity, id: 'new-cycle-id' }),
      ),
    };
    const tontineRepository = {
      findOne: jest.fn().mockResolvedValue(overrides.tontine),
      save: jest.fn((entity: any) => Promise.resolve(entity)),
    };
    const membershipRepository = {
      find: jest.fn().mockResolvedValue(overrides.memberships ?? []),
    };

    const service = new CyclesService(
      cycleRepository as any,
      tontineRepository as any,
      membershipRepository as any,
      {} as any, // transactionRepository
      {} as any, // authService
      { record: jest.fn() } as any, // activity
      {
        notify: jest.fn(),
        names: jest.fn().mockResolvedValue(new Map()),
        membersOf: jest.fn().mockResolvedValue([]),
      } as any, // notifications
    );

    return {
      service,
      cycleRepository,
      tontineRepository,
      membershipRepository,
    };
  };

  it('désigne le membre suivant (position 2) en mode FIXED', async () => {
    const { service, cycleRepository, tontineRepository } = makeService({
      tontine: { ...baseTontine },
      memberships: [
        { user_id: 'user-1', position: 1 },
        { user_id: 'user-2', position: 2 },
        { user_id: 'user-3', position: 3 },
      ],
      pastCycles: [{ beneficiary_id: 'user-1' }],
    });

    const result = await service.advanceCycle('tontine-1');

    expect(result?.beneficiary_id).toBe('user-2');
    expect(cycleRepository.save).toHaveBeenCalled();
    expect(tontineRepository.save).not.toHaveBeenCalled();
  });

  it('passe la tontine à COMPLETED quand tous les membres sont déjà passés', async () => {
    const { service, tontineRepository, cycleRepository } = makeService({
      tontine: { ...baseTontine },
      memberships: [
        { user_id: 'user-1', position: 1 },
        { user_id: 'user-2', position: 2 },
      ],
      pastCycles: [{ beneficiary_id: 'user-1' }, { beneficiary_id: 'user-2' }],
    });

    const result = await service.advanceCycle('tontine-1');

    expect(result).toBeNull();
    expect(cycleRepository.save).not.toHaveBeenCalled();
    expect(tontineRepository.save).toHaveBeenCalledWith(
      expect.objectContaining({ status: TontineStatus.COMPLETED }),
    );
  });

  it('lève NotFoundException si la tontine est introuvable', async () => {
    const { service } = makeService({ tontine: undefined });
    await expect(service.advanceCycle('unknown')).rejects.toThrow(
      NotFoundException,
    );
  });

  it("en mode RANDOM, ne choisit que parmi les membres qui n'ont pas encore été bénéficiaires", async () => {
    const { service } = makeService({
      tontine: { ...baseTontine, selection_method: SelectionMethod.RANDOM },
      memberships: [
        { user_id: 'user-1', position: 1 },
        { user_id: 'user-2', position: 2 },
      ],
      pastCycles: [{ beneficiary_id: 'user-1' }],
    });

    const result = await service.advanceCycle('tontine-1');

    // Un seul membre restant : le tirage aléatoire n'a qu'un choix possible
    expect(result?.beneficiary_id).toBe('user-2');
  });
});
