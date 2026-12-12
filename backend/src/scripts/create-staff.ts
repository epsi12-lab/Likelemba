/**
 * Crée un compte d'équipe pour le back-office.
 *
 *   npm run staff:create -- --email prenom@exemple.com --name "Prénom Nom" --role ADMIN
 *
 * À lancer depuis un poste de confiance, avec les variables de connexion à
 * la base visée et la même BACKOFFICE_ENCRYPTION_KEY que le serveur. Affiche
 * une seule fois le mot de passe et le secret de double authentification.
 */
import 'reflect-metadata';
import { StaffRole } from '../common/entities/staff-user.entity';
import { createStaffAccount } from '../modules/backoffice/create-staff';
import { AppDataSource as dataSource } from '../data-source';

function arg(name: string): string | undefined {
  const index = process.argv.indexOf(`--${name}`);
  return index >= 0 ? process.argv[index + 1] : undefined;
}

async function main() {
  const email = arg('email');
  const name = arg('name');
  const role = (arg('role') ?? 'SUPPORT').toUpperCase() as StaffRole;
  if (!email || !name || !Object.values(StaffRole).includes(role)) {
    console.error(
      'Usage : npm run staff:create -- --email <e-mail> --name "<nom>" [--role SUPPORT|ADMIN]',
    );
    process.exit(1);
  }
  await dataSource.initialize();
  try {
    const created = await createStaffAccount(dataSource, {
      email,
      fullName: name,
      role,
    });
    console.log(`\nCompte d'équipe créé : ${created.email} (${role})`);
    console.log(
      `Mot de passe (à changer dans un coffre, affiché une seule fois) : ${created.password}`,
    );
    console.log(`Secret de double authentification : ${created.secret}`);
    console.log(
      `Lien à ouvrir ou saisir dans l'application d'authentification :\n${created.otpauth}\n`,
    );
  } finally {
    await dataSource.destroy();
  }
}

main().catch((error: unknown) => {
  console.error(error instanceof Error ? error.message : error);
  process.exit(1);
});
