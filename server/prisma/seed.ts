// Seeds the Branch reference table (location code + site type from the branch
// reference sheets), staff login accounts for the role-locked MIS areas, and a
// demo asset so the dashboard is not empty on first run.
import { PrismaClient } from '@prisma/client';
import { hashPassword } from '../src/lib/auth.js';

const prisma = new PrismaClient();

// name, lc (location code), code, branchType, [gateway, subnet, dns]
const branches: {
  name: string;
  lc: string;
  code: string | null;
  branchType: string;
  net?: [string, string, string];
}[] = [
  { name: 'Brc.Bandung', lc: '13', code: 'BDG', branchType: 'SLS & SVC', net: ['192.168.45.001', '255.255.255.192', '192.168.45.036'] },
  { name: 'Brc.Batam', lc: '37', code: 'BTM', branchType: 'SERVICE', net: ['192.168.68.097', '255.255.255.224', '192.168.68.101'] },
  { name: 'Brc.Bogor', lc: '32', code: 'BGR', branchType: 'SLS & SVC', net: ['192.168.47.001', '255.255.255.192', '192.168.47.005'] },
  { name: 'Brc.Cirebon', lc: '14', code: 'CRB', branchType: 'SLS & SVC', net: ['192.168.45.065', '255.255.255.192', '192.168.45.069'] },
  { name: 'Brc.Denpasar', lc: '20', code: 'DPS', branchType: 'SLS & SVC', net: ['192.168.44.001', '255.255.255.192', '192.168.44.005'] },
  { name: 'Brc.Medan', lc: '27', code: 'MDN', branchType: 'SALES', net: ['192.168.53.129', '255.255.255.192', '192.168.53.133'] },
  { name: 'Brc.Palembang', lc: '23', code: 'PLB', branchType: 'SLS & SVC', net: ['192.168.53.193', '255.255.255.192', '192.168.53.253'] },
  { name: 'Brc.Semarang', lc: '15', code: 'SMG', branchType: 'SALES', net: ['192.168.53.001', '255.255.255.192', '192.168.53.061'] },
  { name: 'Brc.Surabaya', lc: '19', code: 'SBY', branchType: 'HUB W/H', net: ['192.168.53.065', '255.255.255.192', '192.168.53.124'] },
  { name: 'Brc.Yogyakarta', lc: '16', code: 'JOG', branchType: 'SLS & SVC', net: ['192.168.45.129', '255.255.255.192', '192.168.45.135'] },
  { name: 'Karawang Office', lc: '81', code: 'KRW', branchType: 'SVC', net: ['192.168.181.001', '255.255.255.000', '192.168.180.130'] },
  { name: 'M O I Jakarta Office', lc: '82', code: 'MOI', branchType: 'OFFICE', net: ['192.168.192.001', '255.255.255.000', '192.168.192.030'] },
  { name: 'Swadaya Office', lc: '83', code: 'SWD', branchType: 'OFFICE', net: ['192.168.194.001', '255.255.255.000', '192.168.194.005'] },
  { name: 'Karawang Logistic (KIIC)', lc: '81', code: 'KIIC', branchType: 'WAREHOUSE' },
  { name: 'SDSS Bekasi', lc: '11', code: 'BKS', branchType: 'SDSS' },
  { name: 'SDSS Cideng', lc: '11', code: 'CDG', branchType: 'SDSS' },
  { name: 'SDSS Fatmawati', lc: '11', code: 'FTW', branchType: 'SDSS' },
  { name: 'SDSS Malang', lc: '26', code: 'MLG', branchType: 'SDSS' },
  { name: 'SDSS Serpong', lc: '11', code: 'SRP', branchType: 'SDSS' },
  { name: 'SDSS Tangerang', lc: '11', code: 'TNG', branchType: 'SDSS' },
  { name: 'Jakarta Bintaro', lc: '12', code: 'BTR', branchType: 'SERVICE' },
  { name: 'Bandung Tasik', lc: '13', code: 'TSK', branchType: 'SUB BRANCH' },
  { name: 'Tasik', lc: '13', code: 'TSK', branchType: 'WAREHOUSE' },
  { name: 'Citereup (Bogor)', lc: '25', code: 'CTR', branchType: 'WAREHOUSE' },
  { name: 'Lombok', lc: '20', code: 'LMB', branchType: 'WAREHOUSE' },
  { name: 'Ternate', lc: '31', code: 'TTE', branchType: 'WAREHOUSE' },
  { name: 'Makassar', lc: '28', code: 'MKS', branchType: 'WAREHOUSE' },
  { name: 'Jember', lc: '39', code: 'JBR', branchType: 'SLS & SVC' },
  { name: 'Jambi', lc: '33', code: 'JMB', branchType: 'SLS & SVC' },
  { name: 'Purwokerto', lc: '17', code: 'PWK', branchType: 'SLS & SVC' },
  { name: 'Pontianak', lc: '30', code: 'PTN', branchType: 'SLS & SVC' },
  { name: 'Padang', lc: '24', code: 'PDG', branchType: 'SLS & SVC' },
  { name: 'Bandar Lampung', lc: '29', code: 'BDL', branchType: 'SLS & SVC' },
  { name: 'Palu', lc: '36', code: 'PAL', branchType: 'SLS & SVC' },
  { name: 'Kediri', lc: '18', code: 'KDR', branchType: 'SLS & SVC' },
  { name: 'Serang', lc: '38', code: 'SRG', branchType: 'SALES' },
  { name: 'Samarinda', lc: '21', code: 'SAM', branchType: 'SALES' },
  { name: 'Manado', lc: '31', code: 'MND', branchType: 'SALES' },
  { name: 'Kendari', lc: '34', code: 'KND', branchType: 'SALES' },
  { name: 'Pekanbaru', lc: '25', code: 'PKB', branchType: 'SALES' },
  { name: 'Malang', lc: '26', code: 'MLG', branchType: 'SERVICE' },
  { name: 'Batam Service', lc: '37', code: 'BTM', branchType: 'WAREHOUSE' },
  { name: 'Surabaya SLS & SVC (MO)', lc: '19', code: 'SBY', branchType: 'SLS & SVC (MO)' },
  { name: 'Samarinda Service', lc: '21', code: 'SAM', branchType: 'SERVICE' },
];

async function main() {
  for (const b of branches) {
    await prisma.branch.upsert({
      where: { name: b.name },
      update: { lc: b.lc, code: b.code, branchType: b.branchType },
      create: {
        name: b.name,
        lc: b.lc,
        code: b.code,
        branchType: b.branchType,
        defaultGateway: b.net?.[0] ?? null,
        defaultSubnet: b.net?.[1] ?? null,
        defaultDns: b.net?.[2] ?? null,
      },
    });
  }

  // Staff accounts for the role-locked MIS sections (dev credentials).
  await prisma.account.upsert({
    where: { username: 'admin' },
    update: {},
    create: {
      username: 'admin',
      displayName: 'MIS Admin',
      role: 'ADMIN',
      email: 'mis.admin@seid.sharp-world.com',
      passwordHash: await hashPassword('admin123'),
    },
  });
  await prisma.account.upsert({
    where: { username: 'engineer' },
    update: {},
    create: {
      username: 'engineer',
      displayName: 'Andi Wijaya',
      role: 'ENGINEER',
      email: 'andi.wijaya@seid.sharp-world.com',
      passwordHash: await hashPassword('engineer123'),
    },
  });
  await prisma.account.upsert({
    where: { username: 'procurement' },
    update: {},
    create: {
      username: 'procurement',
      displayName: 'Procurement Team',
      role: 'PROCUREMENT',
      email: 'procurement@seid.sharp-world.com',
      passwordHash: await hashPassword('procure123'),
    },
  });
  // General-user login (files Wi-Fi / Share Folder requests, follows own status).
  // E-mail matches the demo identity below so "My requests" has content.
  await prisma.account.upsert({
    where: { username: 'user' },
    update: {},
    create: {
      username: 'user',
      displayName: 'Budi Santoso',
      role: 'USER',
      email: 'budi.santoso@seid.sharp-world.com',
      passwordHash: await hashPassword('user123'),
    },
  });

  const demoCount = await prisma.asset.count();
  if (demoCount === 0) {
    const branch = await prisma.branch.findFirst({ where: { name: 'Brc.Bandung' } });
    const user = await prisma.user.create({
      data: {
        globalId: 'GAY000123',
        userName: 'Budi Santoso',
        email: 'budi.santoso@seid.sharp-world.com',
        windowLogin: 'budi.santoso',
        department: 'MIS',
        branchId: branch?.id,
      },
    });
    await prisma.asset.create({
      data: {
        computerName: 'SEID-13MIS45036',
        model: 'Lenovo ThinkCentre M70q',
        cpuVendor: 'INTEL',
        ramGb: 16,
        serialNumber: 'PF3K9Q2L',
        storageC: '256 GB',
        storageD: '512 GB',
        macLan: '00-1A-2B-3C-4D-5E',
        ipAddress: '192.168.45.36',
        subnetMask: branch?.defaultSubnet,
        defaultGateway: branch?.defaultGateway,
        dnsPrimary: branch?.defaultDns,
        proxy: 'proxy3.seid.global.sharp.co.jp:3080',
        osFamily: 'WINDOWS',
        osVersion: 'Windows 11 Pro',
        osArch: 'BIT_64',
        activated: true,
        joinAd: true,
        windowsFirewall: true,
        bitlocker: true,
        status: 'ACTIVE',
        userId: user.id,
        branchId: branch?.id,
        printers: [{ name: 'Kyocera ECOSYS M3645idn', type: 'Network', ip: '192.168.45.50', pin: '4321' }],
        software: {
          pdfReader: true, printPdf: true, sevenZip: true, wsus: true, symantec: true,
          officeVersion: '2021', officeBit: '64', officeSp: '',
          sapLogon: true, fortiClientVpn: true, teleOffice: false, kb40Patch: true,
          autoCad: false, max3ds: false, adobeCreativeCloud: false, corelDraw: false,
          browserIe: false, browserMozilla: true, browserChrome: true,
          emailDataLocation: 'Microsoft Exchange', microsoftExchange: true,
          certLevel: 'LEVEL1', certIe: false, certMozilla: true, certWireless: true,
        },
      },
    });
    await prisma.dmrRequest.create({
      data: {
        requestNumber: 'DMR-2026-0001',
        requestType: 'NEW',
        problem: 'New installation for MIS staff',
        filledByName: 'Budi Santoso',
        misEngineer: 'Andi Wijaya',
        status: 'COMPLETED',
        statusHistory: [{ status: 'COMPLETED', at: new Date().toISOString(), by: 'seed' }] as never,
        assetId: (await prisma.asset.findFirst({ where: { computerName: 'SEID-13MIS45036' } }))?.id,
        userId: user.id,
      },
    });
  }
  await seedHam();
  console.log('Seed complete.');
}

// ---------------------------------------------------------------------------
// HAM demo data: a realistic mix of categories, ages, warranties, custody and
// maintenance so the HAM overview has something to show. Runs once (marker:
// any asset with a supplier recorded).
// ---------------------------------------------------------------------------
async function seedHam() {
  if ((await prisma.asset.count({ where: { supplier: { not: null } } })) > 0) return;
  const DAY = 86_400_000;
  const ago = (days: number) => new Date(Date.now() - days * DAY);
  const ahead = (days: number) => new Date(Date.now() + days * DAY);
  let seq = 0;
  const last = await prisma.asset.findFirst({ where: { assetTag: { startsWith: 'SEID-AT-' } }, orderBy: { assetTag: 'desc' } });
  if (last?.assetTag) seq = Number.parseInt(last.assetTag.slice(8), 10) || 0;
  const tag = () => `SEID-AT-${String(++seq).padStart(5, '0')}`;
  const branch = async (name: string) => (await prisma.branch.findFirst({ where: { name } }))?.id ?? null;

  // the original demo PC gets its procurement data
  const demo = await prisma.asset.findFirst({ where: { computerName: 'SEID-13MIS45036' } });
  if (demo) {
    await prisma.asset.update({
      where: { id: demo.id },
      data: {
        assetTag: demo.assetTag ?? tag(), deviceType: 'PC', manufacturer: 'Lenovo', supplier: 'PT Datascrip',
        poNumber: 'PO-2024-0311', invoiceNumber: 'INV/DS/24/0711', purchaseDate: ago(620), purchaseCost: 14_250_000,
        warrantyExpiry: ahead(475), warrantyProvider: 'Lenovo Premier Support', usefulLifeYears: 4, salvageValue: 500_000,
        location: 'Lt.1 MIS room', costCenter: 'CC-13-MIS', deployedAt: ago(610),
      },
    });
  }

  type Spec = {
    name?: string; cat: 'PC' | 'NOTEBOOK' | 'PRINTER' | 'MONITOR' | 'UPS' | 'NETWORK' | 'SERVER';
    maker: string; model: string; sn: string; branch: string; status: 'IN_STOCK' | 'ACTIVE' | 'IN_REPAIR' | 'RETIRED' | 'DISPOSED';
    ageDays: number; cost: number; warrantyDays: number; supplier: string; holder?: [string, string, string, string];
    ip?: string; location?: string;
  };
  const specs: Spec[] = [
    { name: 'SEID-81MIS86201', cat: 'NOTEBOOK', maker: 'Lenovo', model: 'ThinkPad T14 Gen 4', sn: 'PW0A1B2C', branch: 'Karawang Office', status: 'ACTIVE', ageDays: 210, cost: 21_900_000, warrantyDays: 885, supplier: 'PT Datascrip', holder: ['GAY000201', 'Rina Kartika', 'rina.kartika@seid.sharp-world.com', 'MIS'], ip: '192.168.186.201', location: 'MIS Lt.3' },
    { name: 'SEID-81FAC81170', cat: 'PC', maker: 'Dell', model: 'OptiPlex 7010 SFF', sn: '8XQ2KL3', branch: 'Karawang Office', status: 'ACTIVE', ageDays: 1180, cost: 12_400_000, warrantyDays: 45, supplier: 'PT Mitra Integrasi', holder: ['GAY000318', 'Dewi Lestari', 'dewi.lestari@seid.sharp-world.com', 'ACCOUNTING'], ip: '192.168.181.170', location: 'Finance Lt.2' },
    { name: 'SEID-81SCM84029', cat: 'PC', maker: 'HP', model: 'ProDesk 400 G7', sn: 'SGH0447XYZ', branch: 'Karawang Office', status: 'IN_REPAIR', ageDays: 1560, cost: 10_800_000, warrantyDays: -95, supplier: 'PT Mitra Integrasi', holder: ['GAY000422', 'Agus Pratama', 'agus.pratama@seid.sharp-world.com', 'SCM'], ip: '192.168.184.29' },
    { name: 'SEID-82MPR93234', cat: 'NOTEBOOK', maker: 'Dell', model: 'Latitude 5440', sn: 'JX9P3Q2', branch: 'M O I Jakarta Office', status: 'ACTIVE', ageDays: 95, cost: 19_750_000, warrantyDays: 1000, supplier: 'PT Datascrip', holder: ['GAY000510', 'Yoga Prasetyo', 'yoga.prasetyo@seid.sharp-world.com', 'Product Design'], ip: '192.168.193.234' },
    { name: 'SEID-83SVC94038', cat: 'PC', maker: 'Lenovo', model: 'ThinkCentre M70s', sn: 'MJ0F7Z1K', branch: 'Swadaya Office', status: 'ACTIVE', ageDays: 2050, cost: 9_600_000, warrantyDays: -950, supplier: 'PT Bhinneka', holder: ['GAY000611', 'Hendra Gunawan', 'hendra.gunawan@seid.sharp-world.com', 'CS SWADAYA'], ip: '192.168.194.38' },
    { cat: 'NOTEBOOK', maker: 'Lenovo', model: 'ThinkPad E14 Gen 5', sn: 'PF4STK01', branch: 'Karawang Office', status: 'IN_STOCK', ageDays: 30, cost: 15_300_000, warrantyDays: 1065, supplier: 'PT Datascrip', location: 'MIS store room' },
    { cat: 'NOTEBOOK', maker: 'Lenovo', model: 'ThinkPad E14 Gen 5', sn: 'PF4STK02', branch: 'Karawang Office', status: 'IN_STOCK', ageDays: 30, cost: 15_300_000, warrantyDays: 1065, supplier: 'PT Datascrip', location: 'MIS store room' },
    { cat: 'MONITOR', maker: 'Dell', model: 'P2423H 24"', sn: 'CN0MON2401', branch: 'Karawang Office', status: 'ACTIVE', ageDays: 210, cost: 3_450_000, warrantyDays: 885, supplier: 'PT Datascrip', location: 'MIS Lt.3' },
    { cat: 'MONITOR', maker: 'LG', model: '24MK430H', sn: 'LGMON88310', branch: 'Brc.Bandung', status: 'ACTIVE', ageDays: 1300, cost: 1_900_000, warrantyDays: -205, supplier: 'PT Bhinneka', location: 'Bandung Sales' },
    { cat: 'PRINTER', maker: 'Kyocera', model: 'ECOSYS M3645idn', sn: 'VCF2K00412', branch: 'Brc.Bandung', status: 'ACTIVE', ageDays: 900, cost: 18_500_000, warrantyDays: 60, supplier: 'PT Kyocera Document Solutions', ip: '192.168.45.50', location: 'Bandung office corridor' },
    { cat: 'PRINTER', maker: 'Epson', model: 'L15150', sn: 'X5TP001983', branch: 'Karawang Office', status: 'IN_REPAIR', ageDays: 700, cost: 14_200_000, warrantyDays: 30, supplier: 'PT Epson Indonesia', ip: '192.168.181.60' },
    { cat: 'UPS', maker: 'APC', model: 'Smart-UPS SMT1500I', sn: 'AS2211UPS7', branch: 'Karawang Office', status: 'ACTIVE', ageDays: 1450, cost: 9_800_000, warrantyDays: -10, supplier: 'PT Schneider Electric', location: 'Server room' },
    { cat: 'NETWORK', maker: 'Fortinet', model: 'FortiGate 100F', sn: 'FG100FTK2109', branch: 'Karawang Office', status: 'ACTIVE', ageDays: 1000, cost: 68_000_000, warrantyDays: 460, supplier: 'PT Westcon', ip: '192.168.186.1', location: 'Server room rack A' },
    { cat: 'NETWORK', maker: 'Cisco', model: 'Catalyst 9200-24P', sn: 'JAE24410AB1', branch: 'Swadaya Office', status: 'ACTIVE', ageDays: 1600, cost: 42_000_000, warrantyDays: 20, supplier: 'PT Westcon', ip: '192.168.194.2', location: 'IDF Lt.1' },
    { cat: 'SERVER', maker: 'Dell', model: 'PowerEdge R650', sn: 'SRVR650KRW', branch: 'Karawang Office', status: 'ACTIVE', ageDays: 820, cost: 186_000_000, warrantyDays: 640, supplier: 'PT Mitra Integrasi', ip: '192.168.186.10', location: 'Server room rack B' },
    { cat: 'PC', maker: 'HP', model: 'Compaq Pro 6300', sn: 'SGH3OLD001', branch: 'Brc.Bandung', status: 'RETIRED', ageDays: 3300, cost: 8_200_000, warrantyDays: -2200, supplier: 'PT Bhinneka', location: 'Warehouse' },
    { cat: 'PC', maker: 'Acer', model: 'Veriton M2640', sn: 'DTVOLD0099', branch: 'Brc.Bandung', status: 'DISPOSED', ageDays: 3000, cost: 7_100_000, warrantyDays: -1900, supplier: 'PT Bhinneka' },
  ];

  const ids: Record<string, string> = {};
  for (const s of specs) {
    const assetTag = tag();
    const branchId = await branch(s.branch);
    const user = s.holder
      ? await prisma.user.upsert({
          where: { globalId: s.holder[0] },
          update: {},
          create: { globalId: s.holder[0], userName: s.holder[1], email: s.holder[2], department: s.holder[3], branchId },
        })
      : null;
    const purchaseDate = ago(s.ageDays);
    const asset = await prisma.asset.create({
      data: {
        computerName: s.name ?? assetTag,
        assetTag,
        deviceType: s.cat,
        manufacturer: s.maker,
        model: s.model,
        serialNumber: s.sn,
        status: s.status,
        branchId,
        userId: s.status === 'ACTIVE' || s.status === 'IN_REPAIR' ? user?.id ?? null : null,
        ipAddress: s.ip ?? null,
        location: s.location ?? null,
        supplier: s.supplier,
        poNumber: `PO-${purchaseDate.getFullYear()}-${String(100 + seq).padStart(4, '0')}`,
        purchaseDate,
        purchaseCost: s.cost,
        warrantyExpiry: ahead(s.warrantyDays),
        warrantyProvider: `${s.maker} warranty`,
        usefulLifeYears: s.cat === 'SERVER' || s.cat === 'NETWORK' ? 5 : 4,
        salvageValue: Math.round(s.cost * 0.05),
        deployedAt: s.status === 'IN_STOCK' ? null : ago(s.ageDays - 7),
        disposedAt: s.status === 'DISPOSED' ? ago(40) : null,
        disposalMethod: s.status === 'DISPOSED' ? 'E-waste vendor (certified)' : null,
        osFamily: s.cat === 'PC' || s.cat === 'NOTEBOOK' ? 'WINDOWS' : null,
        osVersion: s.cat === 'PC' || s.cat === 'NOTEBOOK' ? 'Windows 11 Pro' : null,
        joinAd: s.cat === 'PC' || s.cat === 'NOTEBOOK',
      },
    });
    ids[s.sn] = asset.id;
    await prisma.assetEvent.create({
      data: { assetId: asset.id, type: 'CREATED', summary: `Received into register as ${assetTag} (${s.cat})`, by: 'seed', at: purchaseDate },
    });
    if (user && (s.status === 'ACTIVE' || s.status === 'IN_REPAIR')) {
      await prisma.assetAssignment.create({
        data: { assetId: asset.id, userId: user.id, assignedAt: ago(s.ageDays - 7), assignedBy: 'Andi Wijaya', conditionOut: 'Good' },
      });
      await prisma.assetEvent.create({
        data: { assetId: asset.id, type: 'CHECK_OUT', summary: `Checked out to ${user.userName} (${user.globalId})`, by: 'Andi Wijaya', at: ago(s.ageDays - 7) },
      });
    }
    if (s.status === 'DISPOSED') {
      await prisma.assetEvent.create({
        data: { assetId: asset.id, type: 'DISPOSED', summary: 'Status RETIRED → DISPOSED via E-waste vendor (certified)', by: 'Administrator', at: ago(40) },
      });
    }
  }

  // attach the 24" monitor to the ThinkPad desk setup, UPS to the server
  if (ids.CN0MON2401 && ids.PW0A1B2C) await prisma.asset.update({ where: { id: ids.CN0MON2401 }, data: { parentId: ids.PW0A1B2C } });
  if (ids.AS2211UPS7 && ids.SRVR650KRW) await prisma.asset.update({ where: { id: ids.AS2211UPS7 }, data: { parentId: ids.SRVR650KRW } });

  // maintenance history spread over the last year
  const logs: [string, 'REPAIR' | 'PREVENTIVE' | 'UPGRADE' | 'INSPECTION' | 'CLEANING', number, string, number | null, string | null][] = [
    ['SGH0447XYZ', 'REPAIR', 6, 'HDD failure — replaced with 512 GB SSD, data restored', 1_150_000, 'PT Mitra Integrasi'],
    ['SGH0447XYZ', 'UPGRADE', 200, 'RAM upgrade 8 → 16 GB', 650_000, null],
    ['X5TP001983', 'REPAIR', 3, 'Paper feed roller jam — sent to Epson service center', 850_000, 'PT Epson Indonesia'],
    ['VCF2K00412', 'PREVENTIVE', 35, 'Quarterly service: drum + maintenance kit', 2_300_000, 'PT Kyocera Document Solutions'],
    ['VCF2K00412', 'PREVENTIVE', 125, 'Quarterly service: cleaning + firmware', 450_000, 'PT Kyocera Document Solutions'],
    ['AS2211UPS7', 'REPAIR', 80, 'Battery cartridge RBC7 replaced', 3_900_000, 'PT Schneider Electric'],
    ['FG100FTK2109', 'UPGRADE', 150, 'FortiOS upgrade 7.2 → 7.4', null, null],
    ['SRVR650KRW', 'INSPECTION', 20, 'Semi-annual health check, iDRAC logs clean', null, null],
    ['SRVR650KRW', 'UPGRADE', 260, 'Added 2× 1.92 TB SSD to RAID 10', 14_800_000, 'PT Mitra Integrasi'],
    ['8XQ2KL3', 'CLEANING', 300, 'Dust cleaning + thermal paste', 150_000, null],
    ['JAE24410AB1', 'PREVENTIVE', 330, 'IOS-XE patch & config backup', null, null],
  ];
  for (const [sn, type, daysAgo, description, cost, vendor] of logs) {
    const assetId = ids[sn];
    if (!assetId) continue;
    const performedAt = ago(daysAgo);
    await prisma.maintenanceLog.create({
      data: {
        assetId, type, performedAt, description, cost, vendor, performedBy: 'Andi Wijaya',
        nextDueAt: type === 'PREVENTIVE' || type === 'INSPECTION' ? new Date(performedAt.getTime() + 90 * DAY) : null,
      },
    });
    await prisma.assetEvent.create({
      data: { assetId, type: 'MAINTENANCE', summary: `${type}: ${description}`, by: 'Andi Wijaya', at: performedAt },
    });
  }
  console.log(`HAM demo data: ${specs.length} assets, ${logs.length} maintenance logs.`);
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(() => prisma.$disconnect());
