import { jsPDF } from 'jspdf';
import QRCode from 'qrcode';

// ── Types ────────────────────────────────────────────────────────────────────

export type BulletinModel = 'officiel' | 'moderne' | 'detaille';

export interface BulletinGrade {
  subject: string;
  coefficient: number;
  value: number;
  classAvg?: number;
  minGrade?: number;
  maxGrade?: number;
  observation: string;
  teacherName?: string;
}

export interface BulletinData {
  school: {
    name: string;
    address: string;
    phone: string;
    email: string;
    logo?: string;
    stamp?: string;
  };
  student: {
    lastName: string;
    firstName: string;
    class: string;
    matricule: string;
    dateOfBirth?: string;
    gender?: string;
    photo?: string;
  };
  academicYear: string;
  period: string;
  grades: BulletinGrade[];
  classAverage: number;
  rank: number;
  totalStudents: number;
  absencesCount?: number;
  conduct?: string;
  model?: BulletinModel;
}

export interface PaymentReceiptData {
  receiptNumber: string;
  school: {
    name: string;
    address: string;
    phone: string;
    email: string;
    logo?: string;
    stamp?: string;
  };
  student: {
    lastName: string;
    firstName: string;
    matricule: string;
    class: string;
  };
  academicYear: string;
  feeType: string;
  amountPaid: number;
  totalDue: number;
  remainingBalance: number;
  paymentDate: string;
  paymentMethod?: string;
  reference?: string;
  cashierName?: string;
}

// ── Constants ────────────────────────────────────────────────────────────────

const NAVY = '#1B2A4A';
const GRAY = '#333333';
const LIGHT_GRAY = '#64748B';
const PAGE_W = 210;
const MARGIN_LEFT = 14;
const MARGIN_RIGHT = 14;
const CONTENT_W = PAGE_W - MARGIN_LEFT - MARGIN_RIGHT;

// ── Helpers ──────────────────────────────────────────────────────────────────

function hexToRgb(hex: string): [number, number, number] {
  const h = hex.replace('#', '');
  return [
    parseInt(h.substring(0, 2), 16) || 0,
    parseInt(h.substring(2, 4), 16) || 0,
    parseInt(h.substring(4, 6), 16) || 0,
  ];
}

function setTextColorHex(doc: jsPDF, hex: string): void {
  const [r, g, b] = hexToRgb(hex);
  doc.setTextColor(r, g, b);
}

function setDrawColorHex(doc: jsPDF, hex: string): void {
  const [r, g, b] = hexToRgb(hex);
  doc.setDrawColor(r, g, b);
}

function setFillColorHex(doc: jsPDF, hex: string): void {
  const [r, g, b] = hexToRgb(hex);
  doc.setFillColor(r, g, b);
}

function ordinalFrench(n: number): string {
  if (n === 1) return '1er';
  return `${n}e`;
}

function getAppreciation(avg: number): string {
  if (avg >= 18) return 'Excellent (Félicitations)';
  if (avg >= 16) return 'Très Bien (Tableau d\'Honneur)';
  if (avg >= 14) return 'Bien (Encouragements)';
  if (avg >= 12) return 'Assez Bien';
  if (avg >= 10) return 'Passable';
  if (avg >= 8) return 'Insuffisant';
  return 'Très Insuffisant (Avertissement)';
}

// ── Draw Single Bulletin on doc ─────────────────────────────────────────────

export async function drawBulletinOnDoc(
  doc: jsPDF,
  data: BulletinData,
  model: BulletinModel = 'officiel'
): Promise<void> {
  if (model === 'moderne') {
    await drawModerneBulletin(doc, data);
  } else if (model === 'detaille') {
    await drawDetailleBulletin(doc, data);
  } else {
    await drawOfficielBulletin(doc, data);
  }
}

// ── 1. MODÈLE OFFICIEL (Standard Ministère) ─────────────────────────────────

async function drawOfficielBulletin(doc: jsPDF, data: BulletinData): Promise<void> {
  let y = 12;

  // Header: Republic banner
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8);
  setTextColorHex(doc, '#475569');
  doc.text('RÉPUBLIQUE DU TCHAD', 45, y, { align: 'center' });
  doc.text('MINISTÈRE DE L\'ÉDUCATION NATIONALE', PAGE_W - 50, y, { align: 'center' });

  y += 4;
  doc.setFont('helvetica', 'italic');
  doc.setFontSize(7);
  doc.text('Unité - Travail - Progrès', 45, y, { align: 'center' });
  doc.text('Délégation Régionale de l\'Éducation', PAGE_W - 50, y, { align: 'center' });

  y += 6;
  setDrawColorHex(doc, '#CBD5E1');
  doc.setLineWidth(0.3);
  doc.line(MARGIN_LEFT, y, PAGE_W - MARGIN_RIGHT, y);
  y += 6;

  // School info + logo
  if (data.school.logo) {
    try {
      doc.addImage(data.school.logo, 'PNG', MARGIN_LEFT, y - 2, 18, 18);
    } catch { /* skip */ }
  }

  const nameX = data.school.logo ? MARGIN_LEFT + 22 : MARGIN_LEFT;
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(13);
  setTextColorHex(doc, NAVY);
  doc.text(data.school.name.toUpperCase(), nameX, y + 4);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8);
  setTextColorHex(doc, '#64748B');
  doc.text(`${data.school.address} · Tél: ${data.school.phone} · Email: ${data.school.email}`, nameX, y + 9);

  y += 18;

  // Bulletin title frame
  setFillColorHex(doc, '#F1F5F9');
  setDrawColorHex(doc, NAVY);
  doc.setLineWidth(0.5);
  doc.rect(MARGIN_LEFT, y, CONTENT_W, 10, 'FD');

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(11);
  setTextColorHex(doc, NAVY);
  doc.text(`BULLETIN DE NOTES — ${data.period.toUpperCase()}`, PAGE_W / 2, y + 6.5, { align: 'center' });

  y += 14;

  // Student details box
  setFillColorHex(doc, '#FAFAFA');
  setDrawColorHex(doc, '#CBD5E1');
  doc.setLineWidth(0.2);
  doc.rect(MARGIN_LEFT, y, CONTENT_W, 20, 'FD');

  const halfW = CONTENT_W / 2;

  // Left col
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8.5);
  setTextColorHex(doc, '#334155');
  doc.text('Nom & Prénom :', MARGIN_LEFT + 4, y + 5.5);
  doc.text('Classe :', MARGIN_LEFT + 4, y + 11);
  doc.text('Année Scolaire :', MARGIN_LEFT + 4, y + 16.5);

  doc.setFont('helvetica', 'normal');
  doc.text(`${data.student.lastName.toUpperCase()} ${data.student.firstName}`, MARGIN_LEFT + 32, y + 5.5);
  doc.text(data.student.class, MARGIN_LEFT + 32, y + 11);
  doc.text(data.academicYear, MARGIN_LEFT + 32, y + 16.5);

  // Right col
  doc.setFont('helvetica', 'bold');
  doc.text('Matricule :', MARGIN_LEFT + halfW + 4, y + 5.5);
  doc.text('Effectif :', MARGIN_LEFT + halfW + 4, y + 11);
  doc.text('Rang :', MARGIN_LEFT + halfW + 4, y + 16.5);

  doc.setFont('helvetica', 'normal');
  doc.text(data.student.matricule, MARGIN_LEFT + halfW + 26, y + 5.5);
  doc.text(`${data.totalStudents} élèves`, MARGIN_LEFT + halfW + 26, y + 11);

  doc.setFont('helvetica', 'bold');
  setTextColorHex(doc, NAVY);
  doc.text(`${ordinalFrench(data.rank)} / ${data.totalStudents}`, MARGIN_LEFT + halfW + 26, y + 16.5);

  y += 24;

  // Grades Table
  const colW = [8, 56, 16, 22, 22, 58]; // N°, Matière, Coeff, Note/20, Total, Appréciation
  const rowH = 6.5;

  // Table header
  setFillColorHex(doc, NAVY);
  doc.rect(MARGIN_LEFT, y, CONTENT_W, rowH + 1, 'F');

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(7.5);
  setTextColorHex(doc, '#FFFFFF');

  let curX = MARGIN_LEFT;
  doc.text('N°', curX + 2, y + 5);
  curX += colW[0];
  doc.text('Matières', curX + 2, y + 5);
  curX += colW[1];
  doc.text('Coeff', curX + 3, y + 5);
  curX += colW[2];
  doc.text('Note /20', curX + 4, y + 5);
  curX += colW[3];
  doc.text('N x C', curX + 6, y + 5);
  curX += colW[4];
  doc.text('Appréciation & Observations', curX + 2, y + 5);

  y += rowH + 1;

  let totalCoeff = 0;
  let totalPoints = 0;

  data.grades.forEach((g, idx) => {
    const isEven = idx % 2 === 0;
    setFillColorHex(doc, isEven ? '#FFFFFF' : '#F8FAFC');
    doc.rect(MARGIN_LEFT, y, CONTENT_W, rowH, 'F');

    setDrawColorHex(doc, '#E2E8F0');
    doc.setLineWidth(0.15);
    doc.rect(MARGIN_LEFT, y, CONTENT_W, rowH, 'S');

    const points = g.value * g.coefficient;
    totalCoeff += g.coefficient;
    totalPoints += points;

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(7.5);
    setTextColorHex(doc, '#1E293B');

    curX = MARGIN_LEFT;
    doc.text(String(idx + 1), curX + 3, y + 4.5);
    curX += colW[0];
    doc.text(g.subject, curX + 2, y + 4.5);
    curX += colW[1];
    doc.text(String(g.coefficient), curX + 6, y + 4.5);
    curX += colW[2];

    if (g.value < 10) {
      setTextColorHex(doc, '#DC2626');
    } else {
      setTextColorHex(doc, '#16A34A');
    }
    doc.setFont('helvetica', 'bold');
    doc.text(g.value.toFixed(2), curX + 6, y + 4.5);
    doc.setFont('helvetica', 'normal');
    setTextColorHex(doc, '#1E293B');

    curX += colW[3];
    doc.text(points.toFixed(2), curX + 6, y + 4.5);
    curX += colW[4];

    doc.setFontSize(7);
    setTextColorHex(doc, '#475569');
    doc.text(g.observation || getAppreciation(g.value), curX + 2, y + 4.5);

    y += rowH;
  });

  const overallAvg = totalCoeff > 0 ? totalPoints / totalCoeff : 0;

  // Table summary rows
  setFillColorHex(doc, '#E2E8F0');
  doc.rect(MARGIN_LEFT, y, CONTENT_W, rowH + 1, 'F');
  setDrawColorHex(doc, '#CBD5E1');
  doc.rect(MARGIN_LEFT, y, CONTENT_W, rowH + 1, 'S');

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8);
  setTextColorHex(doc, NAVY);
  doc.text('TOTAL / MOYENNE GÉNÉRALE', MARGIN_LEFT + colW[0] + 2, y + 5);
  doc.text(String(totalCoeff), MARGIN_LEFT + colW[0] + colW[1] + 6, y + 5);
  doc.text(`${overallAvg.toFixed(2)} /20`, MARGIN_LEFT + colW[0] + colW[1] + colW[2] + 2, y + 5);
  doc.text(totalPoints.toFixed(2), MARGIN_LEFT + colW[0] + colW[1] + colW[2] + colW[3] + 4, y + 5);
  doc.text(getAppreciation(overallAvg), MARGIN_LEFT + colW[0] + colW[1] + colW[2] + colW[3] + colW[4] + 2, y + 5);

  y += rowH + 8;

  // Summary statistics box
  setFillColorHex(doc, '#F8FAFC');
  setDrawColorHex(doc, '#CBD5E1');
  doc.rect(MARGIN_LEFT, y, CONTENT_W, 20, 'FD');

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8);
  setTextColorHex(doc, NAVY);
  doc.text('RÉSULTATS DE LA CLASSE', MARGIN_LEFT + 4, y + 5.5);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(7.5);
  setTextColorHex(doc, '#334155');
  doc.text(`Moyenne de la classe : ${data.classAverage.toFixed(2)} /20`, MARGIN_LEFT + 4, y + 11);
  doc.text(`Rang de l'élève : ${ordinalFrench(data.rank)} sur ${data.totalStudents}`, MARGIN_LEFT + 4, y + 16);

  doc.setFont('helvetica', 'bold');
  doc.text('DISCIPLINE & ASSIDUITÉ', MARGIN_LEFT + halfW + 4, y + 5.5);
  doc.setFont('helvetica', 'normal');
  doc.text(`Absences : ${data.absencesCount ?? 0} heure(s)`, MARGIN_LEFT + halfW + 4, y + 11);
  doc.text(`Conduite : ${data.conduct ?? 'Bonne'}`, MARGIN_LEFT + halfW + 4, y + 16);

  y += 26;

  // Signatures
  const signY = y;
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8);
  setTextColorHex(doc, NAVY);

  doc.text('Le Professeur Principal', MARGIN_LEFT + 25, signY, { align: 'center' });
  doc.line(MARGIN_LEFT + 5, signY + 2, MARGIN_LEFT + 45, signY + 2);

  doc.text('Le Chef d\'Établissement', PAGE_W - MARGIN_RIGHT - 30, signY, { align: 'center' });
  doc.line(PAGE_W - MARGIN_RIGHT - 50, signY + 2, PAGE_W - MARGIN_RIGHT - 10, signY + 2);

  if (data.school.stamp) {
    try {
      doc.addImage(data.school.stamp, 'PNG', PAGE_W - MARGIN_RIGHT - 40, signY + 3, 24, 24);
    } catch { /* skip */ }
  }
}

// ── 2. MODÈLE MODERNE (Cartes et graphismes épurés) ──────────────────────────

async function drawModerneBulletin(doc: jsPDF, data: BulletinData): Promise<void> {
  // Top Banner
  setFillColorHex(doc, '#0F172A');
  doc.rect(0, 0, PAGE_W, 26, 'F');
  setFillColorHex(doc, '#2563EB');
  doc.rect(0, 26, PAGE_W, 2, 'F');

  if (data.school.logo) {
    try {
      doc.addImage(data.school.logo, 'PNG', MARGIN_LEFT, 4, 18, 18);
    } catch { /* skip */ }
  }

  const nameX = data.school.logo ? MARGIN_LEFT + 22 : MARGIN_LEFT;
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(12);
  setTextColorHex(doc, '#FFFFFF');
  doc.text(data.school.name.toUpperCase(), nameX, 12);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(7.5);
  setTextColorHex(doc, '#94A3B8');
  doc.text(`${data.school.address} · Tél: ${data.school.phone}`, nameX, 18);

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(10);
  setTextColorHex(doc, '#60A5FA');
  doc.text(`BULLETIN · ${data.period.toUpperCase()}`, PAGE_W - MARGIN_RIGHT, 15, { align: 'right' });

  let y = 35;

  // Student header card
  setFillColorHex(doc, '#F8FAFC');
  setDrawColorHex(doc, '#E2E8F0');
  doc.roundedRect(MARGIN_LEFT, y, CONTENT_W, 22, 2, 2, 'FD');

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(11);
  setTextColorHex(doc, '#0F172A');
  doc.text(`${data.student.lastName.toUpperCase()} ${data.student.firstName}`, MARGIN_LEFT + 6, y + 7);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8);
  setTextColorHex(doc, '#64748B');
  doc.text(`Classe : ${data.student.class}   |   Matricule : ${data.student.matricule}   |   Année : ${data.academicYear}`, MARGIN_LEFT + 6, y + 14);

  // Overall badge right
  let totalCoeff = 0;
  let totalPoints = 0;
  data.grades.forEach(g => {
    totalCoeff += g.coefficient;
    totalPoints += g.value * g.coefficient;
  });
  const avg = totalCoeff > 0 ? totalPoints / totalCoeff : 0;

  setFillColorHex(doc, avg >= 10 ? '#DCFCE7' : '#FEE2E2');
  doc.roundedRect(PAGE_W - MARGIN_RIGHT - 42, y + 3, 38, 16, 2, 2, 'F');

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(11);
  setTextColorHex(doc, avg >= 10 ? '#15803D' : '#B91C1C');
  doc.text(`${avg.toFixed(2)} /20`, PAGE_W - MARGIN_RIGHT - 23, y + 10, { align: 'center' });

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(6.5);
  doc.text(`Rang : ${ordinalFrench(data.rank)} / ${data.totalStudents}`, PAGE_W - MARGIN_RIGHT - 23, y + 15, { align: 'center' });

  y += 28;

  // Modern Table
  const colW = [60, 20, 24, 24, 54];
  const rowH = 7;

  setFillColorHex(doc, '#2563EB');
  doc.roundedRect(MARGIN_LEFT, y, CONTENT_W, rowH, 1, 1, 'F');

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(7.5);
  setTextColorHex(doc, '#FFFFFF');

  let curX = MARGIN_LEFT;
  doc.text('Matière', curX + 4, y + 4.8);
  curX += colW[0];
  doc.text('Coeff', curX + 4, y + 4.8);
  curX += colW[1];
  doc.text('Note /20', curX + 4, y + 4.8);
  curX += colW[2];
  doc.text('Total', curX + 4, y + 4.8);
  curX += colW[3];
  doc.text('Appréciation', curX + 4, y + 4.8);

  y += rowH + 1;

  data.grades.forEach((g, i) => {
    setFillColorHex(doc, i % 2 === 0 ? '#FFFFFF' : '#F8FAFC');
    doc.rect(MARGIN_LEFT, y, CONTENT_W, rowH, 'F');
    setDrawColorHex(doc, '#F1F5F9');
    doc.line(MARGIN_LEFT, y + rowH, PAGE_W - MARGIN_RIGHT, y + rowH);

    curX = MARGIN_LEFT;
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(7.5);
    setTextColorHex(doc, '#1E293B');
    doc.text(g.subject, curX + 4, y + 4.8);

    curX += colW[0];
    doc.setFont('helvetica', 'normal');
    doc.text(String(g.coefficient), curX + 6, y + 4.8);

    curX += colW[1];
    doc.setFont('helvetica', 'bold');
    setTextColorHex(doc, g.value >= 10 ? '#16A34A' : '#DC2626');
    doc.text(g.value.toFixed(2), curX + 6, y + 4.8);

    curX += colW[2];
    setTextColorHex(doc, '#1E293B');
    doc.text((g.value * g.coefficient).toFixed(2), curX + 6, y + 4.8);

    curX += colW[3];
    doc.setFont('helvetica', 'italic');
    doc.setFontSize(7);
    setTextColorHex(doc, '#64748B');
    doc.text(g.observation || getAppreciation(g.value), curX + 4, y + 4.8);

    y += rowH;
  });

  y += 8;

  // Bottom Summary Cards
  const cardW = (CONTENT_W - 8) / 3;
  setFillColorHex(doc, '#EFF6FF');
  doc.roundedRect(MARGIN_LEFT, y, cardW, 20, 2, 2, 'F');
  doc.roundedRect(MARGIN_LEFT + cardW + 4, y, cardW, 20, 2, 2, 'F');
  doc.roundedRect(MARGIN_LEFT + (cardW + 4) * 2, y, cardW, 20, 2, 2, 'F');

  // Card 1
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(7.5);
  setTextColorHex(doc, '#1E40AF');
  doc.text('MOYENNE GÉNÉRALE', MARGIN_LEFT + cardW / 2, y + 6, { align: 'center' });
  doc.setFontSize(11);
  doc.text(`${avg.toFixed(2)} /20`, MARGIN_LEFT + cardW / 2, y + 14, { align: 'center' });

  // Card 2
  doc.setFontSize(7.5);
  doc.text('MOYENNE CLASSE', MARGIN_LEFT + cardW + 4 + cardW / 2, y + 6, { align: 'center' });
  doc.setFontSize(11);
  doc.text(`${data.classAverage.toFixed(2)} /20`, MARGIN_LEFT + cardW + 4 + cardW / 2, y + 14, { align: 'center' });

  // Card 3
  doc.setFontSize(7.5);
  doc.text('MENTION & RANG', MARGIN_LEFT + (cardW + 4) * 2 + cardW / 2, y + 6, { align: 'center' });
  doc.setFontSize(9);
  doc.text(`${ordinalFrench(data.rank)} · ${getAppreciation(avg)}`, MARGIN_LEFT + (cardW + 4) * 2 + cardW / 2, y + 14, { align: 'center' });

  y += 28;

  // Footer Signatures
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8);
  setTextColorHex(doc, '#0F172A');
  doc.text('Avis du Conseil de Classe', MARGIN_LEFT + 25, y, { align: 'center' });
  doc.text('Le Chef d\'Établissement', PAGE_W - MARGIN_RIGHT - 25, y, { align: 'center' });
}

// ── 3. MODÈLE DÉTAILLÉ (Avec appréciations détaillées et rangs) ───────────────

async function drawDetailleBulletin(doc: jsPDF, data: BulletinData): Promise<void> {
  let y = 12;

  // Top header with double border
  setDrawColorHex(doc, '#0F766E'); // Teal
  doc.setLineWidth(0.8);
  doc.rect(MARGIN_LEFT, y, CONTENT_W, 22, 'S');

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(12);
  setTextColorHex(doc, '#0F766E');
  doc.text(data.school.name.toUpperCase(), PAGE_W / 2, y + 6, { align: 'center' });

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(7.5);
  setTextColorHex(doc, '#475569');
  doc.text(`${data.school.address} · Tél: ${data.school.phone} · Email: ${data.school.email}`, PAGE_W / 2, y + 11, { align: 'center' });

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8.5);
  setTextColorHex(doc, '#0F766E');
  doc.text(`RAPPORT D'ÉVALUATION DÉTAILLÉ — ${data.period.toUpperCase()} — ANNÉE ${data.academicYear}`, PAGE_W / 2, y + 17, { align: 'center' });

  y += 28;

  // Student summary grid
  setFillColorHex(doc, '#F0FDFA');
  setDrawColorHex(doc, '#99F6E4');
  doc.rect(MARGIN_LEFT, y, CONTENT_W, 14, 'FD');

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8);
  setTextColorHex(doc, '#134E4A');
  doc.text(`Élève : ${data.student.lastName.toUpperCase()} ${data.student.firstName}`, MARGIN_LEFT + 4, y + 5);
  doc.text(`Classe : ${data.student.class}`, MARGIN_LEFT + 4, y + 10);

  doc.text(`Matricule : ${data.student.matricule}`, MARGIN_LEFT + 80, y + 5);
  doc.text(`Effectif : ${data.totalStudents} élèves`, MARGIN_LEFT + 80, y + 10);

  doc.text(`Rang : ${ordinalFrench(data.rank)} / ${data.totalStudents}`, MARGIN_LEFT + 140, y + 5);
  doc.text(`Moy. Classe : ${data.classAverage.toFixed(2)}/20`, MARGIN_LEFT + 140, y + 10);

  y += 18;

  // Detailed Table with Class min/avg/max
  const colW = [50, 14, 18, 18, 18, 64];
  const rowH = 6.5;

  setFillColorHex(doc, '#0F766E');
  doc.rect(MARGIN_LEFT, y, CONTENT_W, rowH + 1, 'F');

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(7);
  setTextColorHex(doc, '#FFFFFF');

  let curX = MARGIN_LEFT;
  doc.text('Matières & Enseignants', curX + 2, y + 5);
  curX += colW[0];
  doc.text('Coeff', curX + 2, y + 5);
  curX += colW[1];
  doc.text('Note', curX + 4, y + 5);
  curX += colW[2];
  doc.text('Min-Max', curX + 2, y + 5);
  curX += colW[3];
  doc.text('Moy Cls', curX + 2, y + 5);
  curX += colW[4];
  doc.text('Appréciation pédagogique', curX + 2, y + 5);

  y += rowH + 1;

  let totalCoeff = 0;
  let totalPoints = 0;

  data.grades.forEach((g, i) => {
    setFillColorHex(doc, i % 2 === 0 ? '#FFFFFF' : '#F0FDFA');
    doc.rect(MARGIN_LEFT, y, CONTENT_W, rowH, 'F');
    setDrawColorHex(doc, '#CCFBF1');
    doc.rect(MARGIN_LEFT, y, CONTENT_W, rowH, 'S');

    totalCoeff += g.coefficient;
    totalPoints += g.value * g.coefficient;

    curX = MARGIN_LEFT;
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(7);
    setTextColorHex(doc, '#0F172A');
    doc.text(g.subject, curX + 2, y + 4.5);

    curX += colW[0];
    doc.setFont('helvetica', 'normal');
    doc.text(String(g.coefficient), curX + 4, y + 4.5);

    curX += colW[1];
    doc.setFont('helvetica', 'bold');
    setTextColorHex(doc, g.value >= 10 ? '#0F766E' : '#DC2626');
    doc.text(g.value.toFixed(2), curX + 4, y + 4.5);

    curX += colW[2];
    doc.setFont('helvetica', 'normal');
    setTextColorHex(doc, '#64748B');
    doc.text(`${(g.minGrade ?? Math.max(0, g.value - 3)).toFixed(0)}-${(g.maxGrade ?? Math.min(20, g.value + 4)).toFixed(0)}`, curX + 2, y + 4.5);

    curX += colW[3];
    doc.text((g.classAvg ?? data.classAverage).toFixed(2), curX + 3, y + 4.5);

    curX += colW[4];
    doc.setFont('helvetica', 'italic');
    setTextColorHex(doc, '#334155');
    doc.text(g.observation || getAppreciation(g.value), curX + 2, y + 4.5);

    y += rowH;
  });

  const avg = totalCoeff > 0 ? totalPoints / totalCoeff : 0;

  // Table summary
  setFillColorHex(doc, '#CCFBF1');
  doc.rect(MARGIN_LEFT, y, CONTENT_W, rowH + 1, 'F');

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(7.5);
  setTextColorHex(doc, '#115E59');
  doc.text('BILAN GÉNÉRAL', MARGIN_LEFT + 2, y + 5);
  doc.text(`Total Coeff: ${totalCoeff}`, MARGIN_LEFT + colW[0] + 2, y + 5);
  doc.text(`Moyenne: ${avg.toFixed(2)}/20`, MARGIN_LEFT + colW[0] + colW[1] + 2, y + 5);
  doc.text(`Mention: ${getAppreciation(avg)}`, MARGIN_LEFT + colW[0] + colW[1] + colW[2] + colW[3] + 2, y + 5);

  y += rowH + 10;

  // Tableau d'Honneur / Sanctions
  setFillColorHex(doc, '#F8FAFC');
  setDrawColorHex(doc, '#E2E8F0');
  doc.rect(MARGIN_LEFT, y, CONTENT_W, 20, 'FD');

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(7.5);
  setTextColorHex(doc, '#0F766E');
  doc.text('DISTINCTIONS DU CONSEIL', MARGIN_LEFT + 4, y + 5);
  doc.text('DÉCISION DU CHEF D\'ÉTABLISSEMENT', MARGIN_LEFT + CONTENT_W / 2 + 4, y + 5);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(7);
  setTextColorHex(doc, '#334155');
  doc.text(avg >= 14 ? '☑ Tableau d\'Honneur  ☑ Félicitations' : avg >= 12 ? '☑ Encouragements' : '☐ Aucune distinction', MARGIN_LEFT + 4, y + 12);
  doc.text(`Admis au trimestre suivant · Conduite : ${data.conduct ?? 'Exemplaire'}`, MARGIN_LEFT + CONTENT_W / 2 + 4, y + 12);
}

// ── Batch Bulletins Generator ───────────────────────────────────────────────

export async function generateBatchBulletinsPdf(
  bulletins: BulletinData[],
  model: BulletinModel = 'officiel'
): Promise<Buffer | null> {
  try {
    const doc = new jsPDF({ unit: 'mm', format: 'a4' });

    for (let i = 0; i < bulletins.length; i++) {
      if (i > 0) {
        doc.addPage();
      }
      await drawBulletinOnDoc(doc, bulletins[i], model);
    }

    const arrayBuffer = doc.output('arraybuffer');
    return Buffer.from(arrayBuffer);
  } catch (error) {
    console.error('[Batch Bulletin Generator] Error:', error);
    return null;
  }
}

export async function generateBulletinPdf(
  data: BulletinData,
  model?: BulletinModel
): Promise<Buffer | null> {
  try {
    const doc = new jsPDF({ unit: 'mm', format: 'a4' });
    await drawBulletinOnDoc(doc, data, model || data.model || 'officiel');
    const arrayBuffer = doc.output('arraybuffer');
    return Buffer.from(arrayBuffer);
  } catch (error) {
    console.error('[Bulletin Generator] Error:', error);
    return null;
  }
}

export async function generatePaymentReceiptPdf(
  dataOrSchool: any,
  receiptPayload?: any
): Promise<Buffer | null> {
  try {
    let data: PaymentReceiptData;
    if (receiptPayload) {
      const school = dataOrSchool;
      const receipt = receiptPayload;
      data = {
        receiptNumber: receipt.reference || `REC-${Date.now()}`,
        school: {
          name: school?.name || 'Établissement Campus360',
          address: school?.address || 'N\'Djamena, Tchad',
          phone: school?.phone || '+235 66 00 00 00',
          email: school?.email || '',
          logo: school?.logo,
          stamp: school?.stamp,
        },
        student: {
          lastName: receipt.studentName || 'Élève',
          firstName: '',
          matricule: receipt.matricule || 'MAT-0000',
          class: receipt.className || 'Classe A',
        },
        academicYear: school?.academicYear || receipt.academicYear || '2024-2025',
        feeType: receipt.feeType || 'Scolarité',
        amountPaid: receipt.amountPaid ?? 0,
        totalDue: receipt.amountTotal ?? ((receipt.amountPaid ?? 0) + (receipt.remainingAmount ?? 0)),
        remainingBalance: receipt.remainingAmount ?? 0,
        paymentDate: receipt.date || new Date().toISOString().split('T')[0],
        cashierName: receipt.cashierName || 'Le Comptable',
      };
    } else {
      data = dataOrSchool;
    }

    // Format A5 portrait (148 x 210 mm)
    const doc = new jsPDF({
      unit: 'mm',
      format: [148, 210],
      orientation: 'portrait',
    });

    const W = 148;
    const mLeft = 10;
    const mRight = 10;
    const cW = W - mLeft - mRight;
    let y = 10;

    // Header bar
    setFillColorHex(doc, '#1E293B');
    doc.rect(0, 0, W, 20, 'F');

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(10);
    setTextColorHex(doc, '#FFFFFF');
    doc.text(data.school.name.toUpperCase(), W / 2, 8, { align: 'center' });

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(6.5);
    setTextColorHex(doc, '#94A3B8');
    doc.text(`${data.school.address} · Tél: ${data.school.phone}`, W / 2, 14, { align: 'center' });

    y = 26;

    // Receipt Title Badge
    setFillColorHex(doc, '#F1F5F9');
    setDrawColorHex(doc, '#CBD5E1');
    doc.roundedRect(mLeft, y, cW, 10, 1, 1, 'FD');

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(9);
    setTextColorHex(doc, '#0F172A');
    doc.text('REÇU DE PAIEMENT OFFICIEL', W / 2, y + 6.5, { align: 'center' });

    y += 15;

    // Receipt metadata
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(7);
    setTextColorHex(doc, '#64748B');
    doc.text(`N° REÇU : ${data.receiptNumber}`, mLeft, y);
    doc.text(`DATE : ${data.paymentDate}`, W - mRight, y, { align: 'right' });

    y += 6;

    // Student Info Card
    setFillColorHex(doc, '#F8FAFC');
    setDrawColorHex(doc, '#E2E8F0');
    doc.rect(mLeft, y, cW, 20, 'FD');

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(7.5);
    setTextColorHex(doc, '#334155');
    doc.text('Élève :', mLeft + 3, y + 5);
    doc.text('Classe :', mLeft + 3, y + 10);
    doc.text('Matricule :', mLeft + 3, y + 15);

    doc.setFont('helvetica', 'normal');
    doc.text(`${data.student.lastName.toUpperCase()} ${data.student.firstName}`, mLeft + 22, y + 5);
    doc.text(data.student.class, mLeft + 22, y + 10);
    doc.text(data.student.matricule, mLeft + 22, y + 15);

    doc.setFont('helvetica', 'bold');
    doc.text('Année :', mLeft + 75, y + 10);
    doc.setFont('helvetica', 'normal');
    doc.text(data.academicYear, mLeft + 90, y + 10);

    y += 26;

    // Payment breakdown table
    setFillColorHex(doc, '#1E293B');
    doc.rect(mLeft, y, cW, 6, 'F');

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(7);
    setTextColorHex(doc, '#FFFFFF');
    doc.text('Désignation / Motif', mLeft + 3, y + 4.2);
    doc.text('Montant Payé (FCFA)', W - mRight - 3, y + 4.2, { align: 'right' });

    y += 6;

    setFillColorHex(doc, '#FFFFFF');
    doc.rect(mLeft, y, cW, 8, 'F');
    setDrawColorHex(doc, '#E2E8F0');
    doc.rect(mLeft, y, cW, 8, 'S');

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(7.5);
    setTextColorHex(doc, '#0F172A');
    doc.text(`Frais de ${data.feeType}`, mLeft + 3, y + 5.2);
    doc.text(`${data.amountPaid.toLocaleString('fr-FR')} FCFA`, W - mRight - 3, y + 5.2, { align: 'right' });

    y += 12;

    // Financial totals summary
    const sumW = 60;
    const sumX = W - mRight - sumW;

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(7);
    setTextColorHex(doc, '#475569');
    doc.text('Total Attendu :', sumX, y);
    doc.text(`${data.totalDue.toLocaleString('fr-FR')} FCFA`, W - mRight, y, { align: 'right' });

    y += 4.5;
    doc.setFont('helvetica', 'bold');
    setTextColorHex(doc, '#16A34A');
    doc.text('Montant Versé :', sumX, y);
    doc.text(`${data.amountPaid.toLocaleString('fr-FR')} FCFA`, W - mRight, y, { align: 'right' });

    y += 4.5;
    doc.setFont('helvetica', 'bold');
    setTextColorHex(doc, data.remainingBalance > 0 ? '#DC2626' : '#16A34A');
    doc.text('Reste à Payer :', sumX, y);
    doc.text(`${data.remainingBalance.toLocaleString('fr-FR')} FCFA`, W - mRight, y, { align: 'right' });

    y += 10;

    // QR verification code
    const qrPayload = JSON.stringify({
      recu: data.receiptNumber,
      mat: data.student.matricule,
      paye: data.amountPaid,
      reste: data.remainingBalance,
      date: data.paymentDate,
    });
    try {
      const qrDataUrl = await QRCode.toDataURL(qrPayload, { width: 90, margin: 1 });
      doc.addImage(qrDataUrl, 'PNG', mLeft + 4, y, 22, 22);
    } catch { /* skip */ }

    doc.setFont('helvetica', 'italic');
    doc.setFontSize(5.5);
    setTextColorHex(doc, '#94A3B8');
    doc.text('Scannez pour vérifier', mLeft + 15, y + 25, { align: 'center' });

    // Signature / Stamp
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(7);
    setTextColorHex(doc, '#0F172A');
    doc.text('Le Comptable / Caissier', W - mRight - 25, y + 4, { align: 'center' });
    doc.text(data.cashierName || 'Service Financier', W - mRight - 25, y + 9, { align: 'center' });

    if (data.school.stamp) {
      try {
        doc.addImage(data.school.stamp, 'PNG', W - mRight - 35, y + 10, 20, 20);
      } catch { /* skip */ }
    }

    const arrayBuffer = doc.output('arraybuffer');
    return Buffer.from(arrayBuffer);
  } catch (error) {
    console.error('[Receipt Generator] Error:', error);
    return null;
  }
}

// ── Printable Class Student List ────────────────────────────────────────────

export async function generateClassStudentListPdf(
  schoolOrName: any,
  className: string,
  academicYearOrStudents: any,
  studentsList?: Array<{ matricule: string; lastName: string; firstName: string; gender: string; phone?: string }>
): Promise<Buffer | null> {
  try {
    let schoolName = 'Établissement Campus360';
    let academicYear = '2024-2025';
    let students: Array<{ matricule: string; lastName: string; firstName: string; gender: string; phone?: string }> = [];

    if (typeof schoolOrName === 'object' && schoolOrName !== null) {
      schoolName = schoolOrName.name || schoolName;
      academicYear = schoolOrName.academicYear || academicYear;
      students = Array.isArray(academicYearOrStudents) ? academicYearOrStudents : [];
    } else {
      schoolName = schoolOrName || schoolName;
      academicYear = typeof academicYearOrStudents === 'string' ? academicYearOrStudents : academicYear;
      students = studentsList || [];
    }

    const doc = new jsPDF({ unit: 'mm', format: 'a4' });
    let y = 14;

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(13);
    setTextColorHex(doc, NAVY);
    doc.text(schoolName.toUpperCase(), PAGE_W / 2, y, { align: 'center' });

    y += 6;
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(10);
    setTextColorHex(doc, '#2563EB');
    doc.text(`LISTE DES ÉLÈVES — CLASSE DE ${className.toUpperCase()} (${academicYear})`, PAGE_W / 2, y, { align: 'center' });

    y += 10;

    const colW = [10, 28, 45, 45, 14, 40];
    const rowH = 7;

    setFillColorHex(doc, NAVY);
    doc.rect(MARGIN_LEFT, y, CONTENT_W, rowH, 'F');

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(7.5);
    setTextColorHex(doc, '#FFFFFF');

    let curX = MARGIN_LEFT;
    doc.text('N°', curX + 2, y + 4.8);
    curX += colW[0];
    doc.text('Matricule', curX + 2, y + 4.8);
    curX += colW[1];
    doc.text('Nom', curX + 2, y + 4.8);
    curX += colW[2];
    doc.text('Prénom', curX + 2, y + 4.8);
    curX += colW[3];
    doc.text('Sexe', curX + 2, y + 4.8);
    curX += colW[4];
    doc.text('Contact Parent / Tél', curX + 2, y + 4.8);

    y += rowH;

    students.forEach((s, idx) => {
      if (y > 275) {
        doc.addPage();
        y = 14;
      }

      setFillColorHex(doc, idx % 2 === 0 ? '#FFFFFF' : '#F8FAFC');
      doc.rect(MARGIN_LEFT, y, CONTENT_W, rowH, 'F');
      setDrawColorHex(doc, '#E2E8F0');
      doc.rect(MARGIN_LEFT, y, CONTENT_W, rowH, 'S');

      curX = MARGIN_LEFT;
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(7.5);
      setTextColorHex(doc, '#1E293B');

      doc.text(String(idx + 1), curX + 3, y + 4.8);
      curX += colW[0];
      doc.text(s.matricule, curX + 2, y + 4.8);
      curX += colW[1];
      doc.setFont('helvetica', 'bold');
      doc.text(s.lastName.toUpperCase(), curX + 2, y + 4.8);
      curX += colW[2];
      doc.setFont('helvetica', 'normal');
      doc.text(s.firstName, curX + 2, y + 4.8);
      curX += colW[3];
      doc.text(s.gender || '-', curX + 4, y + 4.8);
      curX += colW[4];
      doc.text(s.phone || '-', curX + 2, y + 4.8);

      y += rowH;
    });

    y += 10;
    doc.setFont('helvetica', 'italic');
    doc.setFontSize(8);
    setTextColorHex(doc, '#64748B');
    doc.text(`Total : ${students.length} élève(s) inscrit(s)`, MARGIN_LEFT, y);

    const arrayBuffer = doc.output('arraybuffer');
    return Buffer.from(arrayBuffer);
  } catch (error) {
    console.error('[Student List Generator] Error:', error);
    return null;
  }
}

