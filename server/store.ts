import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import type {
  AuditLog,
  Customer,
  Expense,
  MerchantProfile,
  Order,
  Plan,
  Product,
} from '../src/types';

export interface StoredUser {
  id: string;
  merchantId: string;
  fullName: string;
  email: string;
  passwordHash: string;
  role: 'owner' | 'employee' | 'admin';
  emailVerified: boolean;
  status: 'active' | 'suspended';
  createdAt: string;
}

export interface StoredAiDraft {
  id: string;
  merchantId: string;
  inputText: string;
  structuredResult: Record<string, unknown>;
  confirmedOrderId: string | null;
  confirmedAt: string | null;
  createdAt: string;
}

export interface ContactSubmission {
  id: string;
  name: string;
  email: string;
  subject: string;
  message: string;
  createdAt: string;
}

export interface PasswordResetToken {
  tokenHash: string;
  userId: string;
  expiresAt: number;
}

export interface DatabaseState {
  plans: Plan[];
  merchants: MerchantProfile[];
  users: StoredUser[];
  products: Product[];
  customers: Customer[];
  orders: Order[];
  expenses: Expense[];
  aiDrafts: StoredAiDraft[];
  auditLogs: AuditLog[];
  contacts: ContactSubmission[];
  resetTokens: PasswordResetToken[];
}

export const DEMO_MERCHANT_ID = 'merch-demo-atlas';
export const DEMO_USER_ID = 'user-demo-owner';

export function hashPassword(password: string): string {
  const salt = crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(password, salt, 64).toString('hex');
  return `${salt}:${derived}`;
}

export function verifyPassword(password: string, stored: string): boolean {
  const parts = stored.split(':');
  if (parts.length !== 2) return false;
  const [salt, keyHex] = parts;
  if (!salt || !keyHex) return false;
  const keyBuf = Buffer.from(keyHex, 'hex');
  const derivedBuf = crypto.scryptSync(password, salt, 64);
  if (keyBuf.length !== derivedBuf.length) return false;
  return crypto.timingSafeEqual(keyBuf, derivedBuf);
}

export function generateId(prefix: string): string {
  return `${prefix}-${crypto.randomBytes(6).toString('hex')}`;
}

function daysAgoIso(days: number, hour = 11): string {
  const d = new Date();
  d.setUTCDate(d.getUTCDate() - days);
  d.setUTCHours(hour, Math.floor(Math.random() * 45) + 10, 0, 0);
  return d.toISOString();
}

function daysAgoDate(days: number): string {
  const d = new Date();
  d.setUTCDate(d.getUTCDate() - days);
  return d.toISOString().slice(0, 10);
}

function createInitialSeed(): DatabaseState {
  const plans: Plan[] = [
    {
      id: 'free',
      name: 'Free',
      monthlyPriceDzd: 0,
      maxProducts: 20,
      maxOrdersPerMonth: 40,
      maxAiDraftsPerMonth: 15,
      maxTeamMembers: 1,
      active: true,
    },
    {
      id: 'starter',
      name: 'Starter',
      monthlyPriceDzd: 1000,
      maxProducts: 100,
      maxOrdersPerMonth: 200,
      maxAiDraftsPerMonth: 80,
      maxTeamMembers: 1,
      active: true,
    },
    {
      id: 'pro',
      name: 'Pro',
      monthlyPriceDzd: 2000,
      maxProducts: 500,
      maxOrdersPerMonth: 1000,
      maxAiDraftsPerMonth: 350,
      maxTeamMembers: 2,
      active: true,
    },
    {
      id: 'business',
      name: 'Business',
      monthlyPriceDzd: 3500,
      maxProducts: null,
      maxOrdersPerMonth: null,
      maxAiDraftsPerMonth: 1200,
      maxTeamMembers: 6,
      active: true,
    },
  ];

  const demoMerchant: MerchantProfile = {
    id: DEMO_MERCHANT_ID,
    businessName: 'Atelier Kenza (Demo)',
    storeSlug: 'atelier-kenza',
    storeTagline: 'Contemporary North African essentials crafted for everyday movement.',
    storefrontEnabled: true,
    defaultWilaya: 'Alger',
    defaultDeliveryFeeDzd: 450,
    preferredLanguage: 'en',
    planId: 'pro',
    isDemo: true,
    createdAt: daysAgoIso(45),
  };

  // Demo owner account uses a non-usable placeholder hash; visitors access it via explicit POST /api/auth/demo.
  const demoUser: StoredUser = {
    id: DEMO_USER_ID,
    merchantId: DEMO_MERCHANT_ID,
    fullName: 'Kenza Benali',
    email: 'demo@tojjar.dz',
    passwordHash: hashPassword(crypto.randomBytes(32).toString('hex')),
    role: 'owner',
    emailVerified: true,
    status: 'active',
    createdAt: daysAgoIso(45),
  };

  const products: Product[] = [
    {
      id: 'prod-overshirt-01',
      merchantId: DEMO_MERCHANT_ID,
      name: 'Atlas Twill Overshirt',
      sku: 'AK-OVR-01',
      category: 'Outerwear',
      description: 'Structured brushed cotton overshirt with reinforced stitching and breathable lining for mild evenings.',
      imageUrl: '',
      garmentStyle: 'overshirt',
      salePriceDzd: 4900,
      purchaseCostDzd: 2650,
      active: true,
      variants: [
        { id: 'var-ovr-s-for', size: 'S', color: 'Forest Green', colorHex: '#0E5B4B', stockQuantity: 9, lowStockThreshold: 4 },
        { id: 'var-ovr-m-for', size: 'M', color: 'Forest Green', colorHex: '#0E5B4B', stockQuantity: 14, lowStockThreshold: 5 },
        { id: 'var-ovr-l-for', size: 'L', color: 'Forest Green', colorHex: '#0E5B4B', stockQuantity: 3, lowStockThreshold: 5 },
        { id: 'var-ovr-l-san', size: 'L', color: 'Sandstone', colorHex: '#CBBBA0', stockQuantity: 7, lowStockThreshold: 4 },
      ],
      createdAt: daysAgoIso(40),
      updatedAt: daysAgoIso(3),
    },
    {
      id: 'prod-hoodie-02',
      merchantId: DEMO_MERCHANT_ID,
      name: 'Casbah Heavyweight Hoodie',
      sku: 'AK-HOD-02',
      category: 'Knitwear',
      description: '420 GSM combed fleece hoodie with double-lined hood and matte tonal drawstrings.',
      imageUrl: '',
      garmentStyle: 'hoodie',
      salePriceDzd: 5200,
      purchaseCostDzd: 2900,
      active: true,
      variants: [
        { id: 'var-hod-m-nav', size: 'M', color: 'Midnight Navy', colorHex: '#182A3A', stockQuantity: 12, lowStockThreshold: 4 },
        { id: 'var-hod-l-nav', size: 'L', color: 'Midnight Navy', colorHex: '#182A3A', stockQuantity: 16, lowStockThreshold: 5 },
        { id: 'var-hod-xl-chr', size: 'XL', color: 'Charcoal', colorHex: '#33383C', stockQuantity: 2, lowStockThreshold: 4 },
      ],
      createdAt: daysAgoIso(36),
      updatedAt: daysAgoIso(5),
    },
    {
      id: 'prod-jacket-03',
      merchantId: DEMO_MERCHANT_ID,
      name: 'Zellige Field Jacket',
      sku: 'AK-JKT-03',
      category: 'Outerwear',
      description: 'Water-repellent utility jacket with concealed zip pockets and adjustable cuffs.',
      imageUrl: '',
      garmentStyle: 'jacket',
      salePriceDzd: 7800,
      purchaseCostDzd: 4400,
      active: true,
      variants: [
        { id: 'var-jkt-m-oli', size: 'M', color: 'Olive Slate', colorHex: '#4B5749', stockQuantity: 6, lowStockThreshold: 3 },
        { id: 'var-jkt-l-oli', size: 'L', color: 'Olive Slate', colorHex: '#4B5749', stockQuantity: 8, lowStockThreshold: 3 },
        { id: 'var-jkt-l-blk', size: 'L', color: 'Obsidian', colorHex: '#171C21', stockQuantity: 4, lowStockThreshold: 4 },
      ],
      createdAt: daysAgoIso(30),
      updatedAt: daysAgoIso(2),
    },
    {
      id: 'prod-trousers-04',
      merchantId: DEMO_MERCHANT_ID,
      name: 'Dunes Pleated Trousers',
      sku: 'AK-TRS-04',
      category: 'Bottoms',
      description: 'Relaxed tapered cotton-linen trousers designed for office and weekend wear.',
      imageUrl: '',
      garmentStyle: 'trousers',
      salePriceDzd: 4200,
      purchaseCostDzd: 2150,
      active: true,
      variants: [
        { id: 'var-trs-40-st', size: '40', color: 'Stone', colorHex: '#B8B2A6', stockQuantity: 11, lowStockThreshold: 4 },
        { id: 'var-trs-42-st', size: '42', color: 'Stone', colorHex: '#B8B2A6', stockQuantity: 9, lowStockThreshold: 4 },
        { id: 'var-trs-44-es', size: '44', color: 'Espresso', colorHex: '#4A3A30', stockQuantity: 3, lowStockThreshold: 4 },
      ],
      createdAt: daysAgoIso(28),
      updatedAt: daysAgoIso(4),
    },
    {
      id: 'prod-dress-05',
      merchantId: DEMO_MERCHANT_ID,
      name: 'Oran Linen Midi Dress',
      sku: 'AK-DRS-05',
      category: 'Dresses',
      description: 'Breathable washed linen silhouette with belted waist and subtle side slits.',
      imageUrl: '',
      garmentStyle: 'dress',
      salePriceDzd: 5900,
      purchaseCostDzd: 3100,
      active: true,
      variants: [
        { id: 'var-drs-s-ivo', size: 'S', color: 'Ivory Cream', colorHex: '#E5DFD0', stockQuantity: 7, lowStockThreshold: 3 },
        { id: 'var-drs-m-sag', size: 'M', color: 'Sage', colorHex: '#7D968B', stockQuantity: 10, lowStockThreshold: 3 },
        { id: 'var-drs-l-sag', size: 'L', color: 'Sage', colorHex: '#7D968B', stockQuantity: 5, lowStockThreshold: 3 },
      ],
      createdAt: daysAgoIso(22),
      updatedAt: daysAgoIso(1),
    },
    {
      id: 'prod-bag-06',
      merchantId: DEMO_MERCHANT_ID,
      name: 'Sahara Canvas Crossbody',
      sku: 'AK-BAG-06',
      category: 'Accessories',
      description: 'Waxed heavy canvas messenger bag with brass buckle hardware and padded tablet pocket.',
      imageUrl: '',
      garmentStyle: 'bag',
      salePriceDzd: 3600,
      purchaseCostDzd: null, // Intentionally left null on one item to showcase TOJJAR's honest "incomplete data" alert!
      active: true,
      variants: [
        { id: 'var-bag-std-tan', size: 'One Size', color: 'Warm Amber', colorHex: '#C6852D', stockQuantity: 15, lowStockThreshold: 4 },
        { id: 'var-bag-std-for', size: 'One Size', color: 'Forest Green', colorHex: '#0E5B4B', stockQuantity: 11, lowStockThreshold: 4 },
      ],
      createdAt: daysAgoIso(19),
      updatedAt: daysAgoIso(2),
    },
  ];

  const customers: Customer[] = [
    { id: 'cust-1', merchantId: DEMO_MERCHANT_ID, name: 'Amine Rahmani', phone: '0552 48 19 04', wilaya: 'Alger', commune: 'Hydra', address: 'Cité 14 logements, Bt B', createdAt: daysAgoIso(20) },
    { id: 'cust-2', merchantId: DEMO_MERCHANT_ID, name: 'Meriem Boudiaf', phone: '0661 92 31 85', wilaya: 'Oran', commune: 'Bir El Djir', address: 'Boulevard Millénium, Imm 7', createdAt: daysAgoIso(18) },
    { id: 'cust-3', merchantId: DEMO_MERCHANT_ID, name: 'Yacine Khelifi', phone: '0770 15 44 29', wilaya: 'Constantine', commune: 'Ali Mendjeli', address: 'UV 14, Rue des Frères', createdAt: daysAgoIso(14) },
    { id: 'cust-4', merchantId: DEMO_MERCHANT_ID, name: 'Ines Mansouri', phone: '0559 80 73 12', wilaya: 'Sétif', commune: 'El Eulma', address: 'Centre ville, près de la poste', createdAt: daysAgoIso(10) },
    { id: 'cust-5', merchantId: DEMO_MERCHANT_ID, name: 'Karim Ziani', phone: '0698 22 65 40', wilaya: 'Béjaïa', commune: 'Akbou', address: 'Quartier Tighilt', createdAt: daysAgoIso(7) },
    { id: 'cust-6', merchantId: DEMO_MERCHANT_ID, name: 'Sara Djelloul', phone: '0554 31 09 67', wilaya: 'Blida', commune: 'Boufarik', address: 'Rue Larbi Ben Mhidi', createdAt: daysAgoIso(3) },
  ];

  const orders: Order[] = [
    {
      id: 'ord-demo-101',
      orderNumber: 'TJ-2601',
      merchantId: DEMO_MERCHANT_ID,
      customerId: 'cust-1',
      customerName: 'Amine Rahmani',
      customerPhone: '0552 48 19 04',
      customerWilaya: 'Alger',
      customerCommune: 'Hydra',
      customerAddress: 'Cité 14 logements, Bt B',
      source: 'instagram',
      status: 'delivered',
      paymentStatus: 'paid',
      deliveryStatus: 'delivered',
      subtotalDzd: 9800,
      discountDzd: 400,
      deliveryFeeDzd: 400,
      sellerShippingCostDzd: 400,
      totalDzd: 9800,
      carrier: 'Yalidine Express',
      trackingCode: 'YAL-88412',
      returnReason: '',
      notes: 'Requested evening call before delivery.',
      items: [
        { id: 'oi-1', productId: 'prod-overshirt-01', productVariantId: 'var-ovr-m-for', productNameSnapshot: 'Atlas Twill Overshirt', variantLabelSnapshot: 'M / Forest Green', quantity: 2, unitSalePriceDzd: 4900, unitCostSnapshotDzd: 2650 },
      ],
      deliveryEvents: [
        { id: 'de-1', status: 'to_confirm', carrier: '', trackingCode: '', note: 'Order captured from Instagram DM', eventDate: daysAgoIso(12, 10) },
        { id: 'de-2', status: 'shipped', carrier: 'Yalidine Express', trackingCode: 'YAL-88412', note: 'Dispatched from Alger hub', eventDate: daysAgoIso(11, 14) },
        { id: 'de-3', status: 'delivered', carrier: 'Yalidine Express', trackingCode: 'YAL-88412', note: 'COD collected successfully', eventDate: daysAgoIso(10, 17) },
      ],
      createdAt: daysAgoIso(12, 10),
      updatedAt: daysAgoIso(10, 17),
    },
    {
      id: 'ord-demo-102',
      orderNumber: 'TJ-2602',
      merchantId: DEMO_MERCHANT_ID,
      customerId: 'cust-2',
      customerName: 'Meriem Boudiaf',
      customerPhone: '0661 92 31 85',
      customerWilaya: 'Oran',
      customerCommune: 'Bir El Djir',
      customerAddress: 'Boulevard Millénium, Imm 7',
      source: 'whatsapp',
      status: 'delivered',
      paymentStatus: 'paid',
      deliveryStatus: 'delivered',
      subtotalDzd: 11100,
      discountDzd: 0,
      deliveryFeeDzd: 550,
      sellerShippingCostDzd: 550,
      totalDzd: 11650,
      carrier: 'ZR Express',
      trackingCode: 'ZRX-55190',
      returnReason: '',
      notes: 'Gift wrap requested.',
      items: [
        { id: 'oi-2', productId: 'prod-dress-05', productVariantId: 'var-drs-m-sag', productNameSnapshot: 'Oran Linen Midi Dress', variantLabelSnapshot: 'M / Sage', quantity: 1, unitSalePriceDzd: 5900, unitCostSnapshotDzd: 3100 },
        { id: 'oi-3', productId: 'prod-hoodie-02', productVariantId: 'var-hod-m-nav', productNameSnapshot: 'Casbah Heavyweight Hoodie', variantLabelSnapshot: 'M / Midnight Navy', quantity: 1, unitSalePriceDzd: 5200, unitCostSnapshotDzd: 2900 },
      ],
      deliveryEvents: [
        { id: 'de-4', status: 'confirmed', carrier: '', trackingCode: '', note: 'Confirmed via phone call', eventDate: daysAgoIso(9, 11) },
        { id: 'de-5', status: 'delivered', carrier: 'ZR Express', trackingCode: 'ZRX-55190', note: 'Delivered & paid COD', eventDate: daysAgoIso(7, 16) },
      ],
      createdAt: daysAgoIso(9, 11),
      updatedAt: daysAgoIso(7, 16),
    },
    {
      id: 'ord-demo-103',
      orderNumber: 'TJ-2603',
      merchantId: DEMO_MERCHANT_ID,
      customerId: 'cust-3',
      customerName: 'Yacine Khelifi',
      customerPhone: '0770 15 44 29',
      customerWilaya: 'Constantine',
      customerCommune: 'Ali Mendjeli',
      customerAddress: 'UV 14, Rue des Frères',
      source: 'facebook',
      status: 'delivered',
      paymentStatus: 'paid',
      deliveryStatus: 'delivered',
      subtotalDzd: 7800,
      discountDzd: 0,
      deliveryFeeDzd: 550,
      sellerShippingCostDzd: 550,
      totalDzd: 8350,
      carrier: 'Maystro Delivery',
      trackingCode: 'MYS-30244',
      returnReason: '',
      notes: '',
      items: [
        { id: 'oi-4', productId: 'prod-jacket-03', productVariantId: 'var-jkt-l-oli', productNameSnapshot: 'Zellige Field Jacket', variantLabelSnapshot: 'L / Olive Slate', quantity: 1, unitSalePriceDzd: 7800, unitCostSnapshotDzd: 4400 },
      ],
      deliveryEvents: [
        { id: 'de-6', status: 'delivered', carrier: 'Maystro Delivery', trackingCode: 'MYS-30244', note: 'Delivered stop desk Constantine', eventDate: daysAgoIso(5, 13) },
      ],
      createdAt: daysAgoIso(6, 9),
      updatedAt: daysAgoIso(5, 13),
    },
    {
      id: 'ord-demo-104',
      orderNumber: 'TJ-2604',
      merchantId: DEMO_MERCHANT_ID,
      customerId: 'cust-4',
      customerName: 'Ines Mansouri',
      customerPhone: '0559 80 73 12',
      customerWilaya: 'Sétif',
      customerCommune: 'El Eulma',
      customerAddress: 'Centre ville, près de la poste',
      source: 'ai_draft',
      status: 'delivered',
      paymentStatus: 'paid',
      deliveryStatus: 'delivered',
      subtotalDzd: 7800,
      discountDzd: 0,
      deliveryFeeDzd: 550,
      sellerShippingCostDzd: 550,
      totalDzd: 8350,
      carrier: 'Yalidine Express',
      trackingCode: 'YAL-91204',
      returnReason: '',
      notes: 'Draft extracted from Darija message and confirmed by merchant.',
      items: [
        { id: 'oi-5', productId: 'prod-trousers-04', productVariantId: 'var-trs-40-st', productNameSnapshot: 'Dunes Pleated Trousers', variantLabelSnapshot: '40 / Stone', quantity: 1, unitSalePriceDzd: 4200, unitCostSnapshotDzd: 2150 },
        { id: 'oi-6', productId: 'prod-bag-06', productVariantId: 'var-bag-std-tan', productNameSnapshot: 'Sahara Canvas Crossbody', variantLabelSnapshot: 'One Size / Warm Amber', quantity: 1, unitSalePriceDzd: 3600, unitCostSnapshotDzd: null },
      ],
      deliveryEvents: [
        { id: 'de-7', status: 'delivered', carrier: 'Yalidine Express', trackingCode: 'YAL-91204', note: 'Delivered to customer', eventDate: daysAgoIso(3, 15) },
      ],
      createdAt: daysAgoIso(4, 10),
      updatedAt: daysAgoIso(3, 15),
    },
    {
      id: 'ord-demo-105',
      orderNumber: 'TJ-2605',
      merchantId: DEMO_MERCHANT_ID,
      customerId: 'cust-5',
      customerName: 'Karim Ziani',
      customerPhone: '0698 22 65 40',
      customerWilaya: 'Béjaïa',
      customerCommune: 'Akbou',
      customerAddress: 'Quartier Tighilt',
      source: 'instagram',
      status: 'returned',
      paymentStatus: 'unpaid',
      deliveryStatus: 'returned',
      subtotalDzd: 5200,
      discountDzd: 0,
      deliveryFeeDzd: 550,
      sellerShippingCostDzd: 650,
      totalDzd: 5750,
      carrier: 'Noest Express',
      trackingCode: 'NST-44021',
      returnReason: 'Customer unreachable after 3 delivery attempts.',
      notes: 'Excluded from realized revenue per TOJJAR accounting policy.',
      items: [
        { id: 'oi-7', productId: 'prod-hoodie-02', productVariantId: 'var-hod-l-nav', productNameSnapshot: 'Casbah Heavyweight Hoodie', variantLabelSnapshot: 'L / Midnight Navy', quantity: 1, unitSalePriceDzd: 5200, unitCostSnapshotDzd: 2900 },
      ],
      deliveryEvents: [
        { id: 'de-8', status: 'shipped', carrier: 'Noest Express', trackingCode: 'NST-44021', note: 'Dispatched', eventDate: daysAgoIso(5, 11) },
        { id: 'de-9', status: 'returned', carrier: 'Noest Express', trackingCode: 'NST-44021', note: 'Return logged after 3 failed calls', eventDate: daysAgoIso(2, 18) },
      ],
      createdAt: daysAgoIso(6, 15),
      updatedAt: daysAgoIso(2, 18),
    },
    {
      id: 'ord-demo-106',
      orderNumber: 'TJ-2606',
      merchantId: DEMO_MERCHANT_ID,
      customerId: 'cust-6',
      customerName: 'Sara Djelloul',
      customerPhone: '0554 31 09 67',
      customerWilaya: 'Blida',
      customerCommune: 'Boufarik',
      customerAddress: 'Rue Larbi Ben Mhidi',
      source: 'storefront',
      status: 'shipped',
      paymentStatus: 'pending_cod',
      deliveryStatus: 'in_transit',
      subtotalDzd: 4900,
      discountDzd: 0,
      deliveryFeeDzd: 400,
      sellerShippingCostDzd: 400,
      totalDzd: 5300,
      carrier: 'Yalidine Express',
      trackingCode: 'YAL-94820',
      returnReason: '',
      notes: 'Online storefront COD order.',
      items: [
        { id: 'oi-8', productId: 'prod-overshirt-01', productVariantId: 'var-ovr-s-for', productNameSnapshot: 'Atlas Twill Overshirt', variantLabelSnapshot: 'S / Forest Green', quantity: 1, unitSalePriceDzd: 4900, unitCostSnapshotDzd: 2650 },
      ],
      deliveryEvents: [
        { id: 'de-10', status: 'confirmed', carrier: '', trackingCode: '', note: 'Order confirmed', eventDate: daysAgoIso(1, 10) },
        { id: 'de-11', status: 'shipped', carrier: 'Yalidine Express', trackingCode: 'YAL-94820', note: 'Picked up by courier', eventDate: daysAgoIso(1, 16) },
      ],
      createdAt: daysAgoIso(1, 9),
      updatedAt: daysAgoIso(1, 16),
    },
    {
      id: 'ord-demo-107',
      orderNumber: 'TJ-2607',
      merchantId: DEMO_MERCHANT_ID,
      customerId: 'cust-1',
      customerName: 'Amine Rahmani',
      customerPhone: '0552 48 19 04',
      customerWilaya: 'Alger',
      customerCommune: 'Hydra',
      customerAddress: 'Cité 14 logements, Bt B',
      source: 'whatsapp',
      status: 'to_confirm',
      paymentStatus: 'pending_cod',
      deliveryStatus: 'pending',
      subtotalDzd: 4200,
      discountDzd: 0,
      deliveryFeeDzd: 400,
      sellerShippingCostDzd: 400,
      totalDzd: 4600,
      carrier: '',
      trackingCode: '',
      returnReason: '',
      notes: 'Waiting for phone confirmation.',
      items: [
        { id: 'oi-9', productId: 'prod-trousers-04', productVariantId: 'var-trs-42-st', productNameSnapshot: 'Dunes Pleated Trousers', variantLabelSnapshot: '42 / Stone', quantity: 1, unitSalePriceDzd: 4200, unitCostSnapshotDzd: 2150 },
      ],
      deliveryEvents: [
        { id: 'de-12', status: 'to_confirm', carrier: '', trackingCode: '', note: 'Created today', eventDate: daysAgoIso(0, 8) },
      ],
      createdAt: daysAgoIso(0, 8),
      updatedAt: daysAgoIso(0, 8),
    },
    {
      id: 'ord-demo-108',
      orderNumber: 'TJ-2608',
      merchantId: DEMO_MERCHANT_ID,
      customerId: 'cust-3',
      customerName: 'Yacine Khelifi',
      customerPhone: '0770 15 44 29',
      customerWilaya: 'Constantine',
      customerCommune: 'Ali Mendjeli',
      customerAddress: 'UV 14, Rue des Frères',
      source: 'instagram',
      status: 'preparing',
      paymentStatus: 'pending_cod',
      deliveryStatus: 'pending',
      subtotalDzd: 5200,
      discountDzd: 0,
      deliveryFeeDzd: 550,
      sellerShippingCostDzd: 550,
      totalDzd: 5750,
      carrier: 'ZR Express',
      trackingCode: '',
      returnReason: '',
      notes: 'Pack with extra protective sleeve.',
      items: [
        { id: 'oi-10', productId: 'prod-hoodie-02', productVariantId: 'var-hod-xl-chr', productNameSnapshot: 'Casbah Heavyweight Hoodie', variantLabelSnapshot: 'XL / Charcoal', quantity: 1, unitSalePriceDzd: 5200, unitCostSnapshotDzd: 2900 },
      ],
      deliveryEvents: [
        { id: 'de-13', status: 'confirmed', carrier: 'ZR Express', trackingCode: '', note: 'Verified stock & address', eventDate: daysAgoIso(0, 9) },
      ],
      createdAt: daysAgoIso(0, 9),
      updatedAt: daysAgoIso(0, 10),
    },
  ];

  const expenses: Expense[] = [
    { id: 'exp-1', merchantId: DEMO_MERCHANT_ID, category: 'ads', amountDzd: 3800, expenseDate: daysAgoDate(10), orderId: null, note: 'Instagram & Facebook reel boost (Overshirt drop)', createdAt: daysAgoIso(10) },
    { id: 'exp-2', merchantId: DEMO_MERCHANT_ID, category: 'packaging', amountDzd: 950, expenseDate: daysAgoDate(8), orderId: null, note: '50 kraft mailers and tissue sheets', createdAt: daysAgoIso(8) },
    { id: 'exp-3', merchantId: DEMO_MERCHANT_ID, category: 'ads', amountDzd: 2600, expenseDate: daysAgoDate(4), orderId: null, note: 'TikTok & Instagram story ads (Weekend)', createdAt: daysAgoIso(4) },
    { id: 'exp-4', merchantId: DEMO_MERCHANT_ID, category: 'returns', amountDzd: 650, expenseDate: daysAgoDate(2), orderId: 'ord-demo-105', note: 'Return fee charged by Noest Express', createdAt: daysAgoIso(2) },
    { id: 'exp-5', merchantId: DEMO_MERCHANT_ID, category: 'other', amountDzd: 700, expenseDate: daysAgoDate(1), orderId: null, note: 'Local courier pickup tip & labels', createdAt: daysAgoIso(1) },
  ];

  const auditLogs: AuditLog[] = [
    { id: 'log-1', merchantId: DEMO_MERCHANT_ID, actorUserId: DEMO_USER_ID, actorName: 'Kenza Benali', action: 'order.created', entityType: 'order', entityId: 'ord-demo-108', summary: 'Order TJ-2608 created and moved to Preparing', createdAt: daysAgoIso(0, 9) },
    { id: 'log-2', merchantId: DEMO_MERCHANT_ID, actorUserId: DEMO_USER_ID, actorName: 'Kenza Benali', action: 'expense.added', entityType: 'expense', entityId: 'exp-4', summary: 'Logged 650 DA return fee for TJ-2605', createdAt: daysAgoIso(2, 18) },
    { id: 'log-3', merchantId: DEMO_MERCHANT_ID, actorUserId: DEMO_USER_ID, actorName: 'Kenza Benali', action: 'ai_draft.confirmed', entityType: 'order', entityId: 'ord-demo-104', summary: 'Confirmed AI-drafted order TJ-2604 after human review', createdAt: daysAgoIso(4, 10) },
    { id: 'log-4', merchantId: DEMO_MERCHANT_ID, actorUserId: DEMO_USER_ID, actorName: 'Kenza Benali', action: 'stock.adjusted', entityType: 'product', entityId: 'prod-overshirt-01', summary: 'Updated low-stock alert threshold on Atlas Twill Overshirt', createdAt: daysAgoIso(5, 14) },
  ];

  return {
    plans,
    merchants: [demoMerchant],
    users: [demoUser],
    products,
    customers,
    orders,
    expenses,
    aiDrafts: [],
    auditLogs,
    contacts: [],
    resetTokens: [],
  };
}

class TojjarStore {
  private filePath: string;
  private state: DatabaseState;

  constructor() {
    const dataDir = process.env.DATA_DIR?.trim();
    this.filePath = dataDir
      ? path.resolve(dataDir, 'tojjar-store.json')
      : path.resolve(process.cwd(), 'data', 'tojjar-store.json');
    this.state = this.load();
  }

  private load(): DatabaseState {
    try {
      if (fs.existsSync(this.filePath)) {
        const raw = fs.readFileSync(this.filePath, 'utf-8');
        const parsed = JSON.parse(raw) as DatabaseState;
        if (parsed && Array.isArray(parsed.merchants) && Array.isArray(parsed.plans)) {
          return parsed;
        }
      }
    } catch {
      // Fallback to fresh seed if store file is corrupt or unreadable.
    }
    const seed = createInitialSeed();
    this.persist(seed);
    return seed;
  }

  private persist(next: DatabaseState): void {
    try {
      const dir = path.dirname(this.filePath);
      if (!fs.existsSync(dir)) {
        fs.mkdirSync(dir, { recursive: true });
      }
      const tmp = `${this.filePath}.tmp`;
      fs.writeFileSync(tmp, JSON.stringify(next, null, 2), 'utf-8');
      fs.renameSync(tmp, this.filePath);
    } catch {
      // Continue operating in memory if disk write fails in read-only sandbox.
    }
  }

  get data(): DatabaseState {
    return this.state;
  }

  save(): void {
    this.persist(this.state);
  }

  appendAudit(entry: Omit<AuditLog, 'id' | 'createdAt'>): void {
    this.state.auditLogs.unshift({
      ...entry,
      id: generateId('log'),
      createdAt: new Date().toISOString(),
    });
    if (this.state.auditLogs.length > 500) {
      this.state.auditLogs = this.state.auditLogs.slice(0, 500);
    }
    this.save();
  }
}

export const db = new TojjarStore();
