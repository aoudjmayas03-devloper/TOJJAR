export const ALGERIAN_WILAYAS: Array<{ code: string; name: string; defaultFeeDzd: number }> = [
  { code: '01', name: 'Adrar', defaultFeeDzd: 900 },
  { code: '02', name: 'Chlef', defaultFeeDzd: 550 },
  { code: '03', name: 'Laghouat', defaultFeeDzd: 750 },
  { code: '04', name: 'Oum El Bouaghi', defaultFeeDzd: 650 },
  { code: '05', name: 'Batna', defaultFeeDzd: 600 },
  { code: '06', name: 'Béjaïa', defaultFeeDzd: 550 },
  { code: '07', name: 'Biskra', defaultFeeDzd: 650 },
  { code: '08', name: 'Béchar', defaultFeeDzd: 900 },
  { code: '09', name: 'Blida', defaultFeeDzd: 400 },
  { code: '10', name: 'Bouira', defaultFeeDzd: 500 },
  { code: '11', name: 'Tamanrasset', defaultFeeDzd: 1200 },
  { code: '12', name: 'Tébessa', defaultFeeDzd: 700 },
  { code: '13', name: 'Tlemcen', defaultFeeDzd: 650 },
  { code: '14', name: 'Tiaret', defaultFeeDzd: 650 },
  { code: '15', name: 'Tizi Ouzou', defaultFeeDzd: 500 },
  { code: '16', name: 'Alger', defaultFeeDzd: 400 },
  { code: '17', name: 'Djelfa', defaultFeeDzd: 700 },
  { code: '18', name: 'Jijel', defaultFeeDzd: 600 },
  { code: '19', name: 'Sétif', defaultFeeDzd: 550 },
  { code: '20', name: 'Saïda', defaultFeeDzd: 650 },
  { code: '21', name: 'Skikda', defaultFeeDzd: 600 },
  { code: '22', name: 'Sidi Bel Abbès', defaultFeeDzd: 650 },
  { code: '23', name: 'Annaba', defaultFeeDzd: 600 },
  { code: '24', name: 'Guelma', defaultFeeDzd: 650 },
  { code: '25', name: 'Constantine', defaultFeeDzd: 550 },
  { code: '26', name: 'Médéa', defaultFeeDzd: 500 },
  { code: '27', name: 'Mostaganem', defaultFeeDzd: 600 },
  { code: '28', name: 'M’Sila', defaultFeeDzd: 650 },
  { code: '29', name: 'Mascara', defaultFeeDzd: 650 },
  { code: '30', name: 'Ouargla', defaultFeeDzd: 850 },
  { code: '31', name: 'Oran', defaultFeeDzd: 550 },
  { code: '32', name: 'El Bayadh', defaultFeeDzd: 800 },
  { code: '34', name: 'Bordj Bou Arréridj', defaultFeeDzd: 550 },
  { code: '35', name: 'Boumerdès', defaultFeeDzd: 450 },
  { code: '36', name: 'El Tarf', defaultFeeDzd: 650 },
  { code: '38', name: 'Tissemsilt', defaultFeeDzd: 650 },
  { code: '39', name: 'El Oued', defaultFeeDzd: 800 },
  { code: '40', name: 'Khenchela', defaultFeeDzd: 650 },
  { code: '41', name: 'Souk Ahras', defaultFeeDzd: 700 },
  { code: '42', name: 'Tipaza', defaultFeeDzd: 450 },
  { code: '43', name: 'Mila', defaultFeeDzd: 600 },
  { code: '44', name: 'Aïn Defla', defaultFeeDzd: 550 },
  { code: '45', name: 'Naâma', defaultFeeDzd: 800 },
  { code: '46', name: 'Aïn Témouchent', defaultFeeDzd: 600 },
  { code: '47', name: 'Ghardaïa', defaultFeeDzd: 800 },
  { code: '48', name: 'Relizane', defaultFeeDzd: 600 },
];

export const CARRIERS = [
  'Yalidine Express',
  'ZR Express',
  'Maystro Delivery',
  'Noest Express',
  'Anderson Logistique',
  'Coursier local',
];

export function getWilayaDefaultFee(wilayaName: string): number {
  const found = ALGERIAN_WILAYAS.find(
    (w) => w.name.toLowerCase() === wilayaName.trim().toLowerCase()
  );
  return found?.defaultFeeDzd ?? 600;
}
