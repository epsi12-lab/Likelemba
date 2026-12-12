/**
 * Crée un compte d'équipe pour le back-office.
 *
 *   npm run staff:create -- --email prenom@exemple.com --name "Prénom Nom" --role ADMIN
 *
 * À lancer depuis un poste de confiance, avec les variables de connexion à
 * la base visée et la même BACKOFFICE_ENCRYPTION_KEY que le serveur. Le mot
 * de passe est saisi sans affichage ; seul le secret de double
 * authentification est montré, une fois, pour l'enregistrer.
 */
import 'reflect-metadata';
import { StaffRole } from '../common/entities/staff-user.entity';
import {
  STAFF_PASSWORD_MIN_LENGTH,
  createStaffAccount,
} from '../modules/backoffice/create-staff';
import { AppDataSource as dataSource } from '../data-source';

function arg(name: string): string | undefined {
  const index = process.argv.indexOf(`--${name}`);
  return index >= 0 ? process.argv[index + 1] : undefined;
}

/** Lit une ligne au clavier sans l'afficher. */
function readHidden(prompt: string): Promise<string> {
  return new Promise((resolve, reject) => {
    const stdin = process.stdin;
    if (!stdin.isTTY) {
      reject(new Error('Lancez la commande dans un terminal interactif.'));
      return;
    }
    process.stdout.write(prompt);
    stdin.setRawMode(true);
    stdin.resume();
    stdin.setEncoding('utf8');
    let value = '';
    const onData = (chunk: string) => {
      for (const char of chunk) {
        if (char === '\r' || char === '\n') {
          stdin.setRawMode(false);
          stdin.pause();
          stdin.off('data', onData);
          process.stdout.write('\n');
          resolve(value);
          return;
        }
        if (char === '\u0003') process.exit(130);
        if (char === '\u007f') value = value.slice(0, -1);
        else value += char;
      }
    };
    stdin.on('data', onData);
  });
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
  const password = await readHidden(
    `Mot de passe (${STAFF_PASSWORD_MIN_LENGTH} caractères au moins, rien ne s'affiche) : `,
  );
  const confirm = await readHidden('Confirmez le mot de passe : ');
  if (password !== confirm) {
    console.error('Les deux saisies diffèrent.');
    process.exit(1);
  }
  await dataSource.initialize();
  try {
    const created = await createStaffAccount(dataSource, {
      email,
      fullName: name,
      role,
      password,
    });
    console.log(`\nCompte d'équipe créé : ${created.email} (${role})`);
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
