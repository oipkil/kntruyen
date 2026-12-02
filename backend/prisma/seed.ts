import 'dotenv/config';
import bcrypt from 'bcryptjs';
import { PrismaClient, UserRole } from '@prisma/client';

const prisma = new PrismaClient();

async function main(): Promise<void> {
  const adminEmail = (process.env.ADMIN_EMAIL ?? 'admin@wedtruyen.local').trim().toLowerCase();
  const adminPassword = process.env.ADMIN_PASSWORD ?? 'Admin@123456';
  const passwordHash = await bcrypt.hash(adminPassword, 10);

  await prisma.siteConfig.upsert({
    where: { id: 1 },
    update: {},
    create: {
      id: 1,
      vietqrEnabled: false,
      vietqrBankId: '',
      vietqrAccountNo: '',
      vietqrAccountName: '',
      vietqrDefaultMessage: 'Ung ho WedTruyen',
      vietqrThankYouText: 'Cảm ơn bạn đã ủng hộ nhóm dịch!',
      sponsorEnabled: false,
      sponsorUrls: [],
      cooldownMinutes: 30,
    },
  });

  await prisma.user.upsert({
    where: { email: adminEmail },
    update: {
      passwordHash,
      role: UserRole.ADMIN,
    },
    create: {
      email: adminEmail,
      passwordHash,
      displayName: 'Admin',
      role: UserRole.ADMIN,
    },
  });

  console.log(`Seeded SiteConfig (id=1) and ADMIN account (${adminEmail}).`);
}

main()
  .catch((err) => {
    console.error('Seed failed:', err);
    process.exitCode = 1;
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
