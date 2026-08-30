import { jsPDF } from 'jspdf';

// ── Types ────────────────────────────────────────────────────────────────────

export interface BulletinGrade {
  subject: string;
  coefficient: number;
  value: number;
  observation: string;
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
  };
  academicYear: string;
  period: string;
  grades: BulletinGrade[];
  classAverage: number;
  rank: number;
  totalStudents: number;
}

// ── Constants ────────────────────────────────────────────────────────────────

const NAVY = '#1B2A4A';
const GRAY = '#333333';
const LIGHT_GRAY = '#999999';
const LINE_COLOR = '#CCCCCC';
const WHITE = '#FFFFFF';
const PAGE_W = 210;
const MARGIN_LEFT = 15;
const MARGIN_RIGHT = 15;
const CONTENT_W = PAGE_W - MARGIN_LEFT - MARGIN_RIGHT;

type Alignment = 'left' | 'center' | 'right';

// ── Helpers ──────────────────────────────────────────────────────────────────

function textColor(doc: jsPDF, color: string): void {
  const hex = color.replace('#', '');
  const r = parseInt(hex.substring(0, 2), 16);
  const g = parseInt(hex.substring(2, 4), 16);
  const b = parseInt(hex.substring(4, 6), 16);
  doc.setTextColor(r, g, b);
}

function drawColorLine(doc: jsPDF, x1: number, y: number, x2: number, color: string): void {
  const hex = color.replace('#', '');
  const r = parseInt(hex.substring(0, 2), 16);
  const g = parseInt(hex.substring(2, 4), 16);
  const b = parseInt(hex.substring(4, 6), 16);
  doc.setDrawColor(r, g, b);
  doc.setLineWidth(0.3);
  doc.line(x1, y, x2, y);
}

function setFont(
  doc: jsPDF,
  family: 'helvetica' | 'courier' | 'times',
  style: 'normal' | 'bold' | 'italic' | 'bolditalic',
  sizePt: number,
): void {
  doc.setFont(family, style);
  doc.setFontSize(sizePt);
}

/** Draw a simple bordered table.  cols = array of widths (mm) in order. */
function drawTable(
  doc: jsPDF,
  x: number,
  y: number,
  cols: number[],
  rows: string[][],
  rowHeight = 8,
  headerColor = NAVY,
  headerTextColor = WHITE,
): number {
  const totalW = cols.reduce((s, w) => s + w, 0);
  let curY = y;

  rows.forEach((row, ri) => {
    const isHeader = ri === 0;

    // cell background
    if (isHeader) {
      const hex = headerColor.replace('#', '');
      doc.setFillColor(
        parseInt(hex.substring(0, 2), 16),
        parseInt(hex.substring(2, 4), 16),
        parseInt(hex.substring(4, 6), 16),
      );
      doc.rect(x, curY, totalW, rowHeight, 'F');
    }

    // cell borders
    doc.setDrawColor(GRAY);
    doc.setLineWidth(0.15);
    let cx = x;
    for (const w of cols) {
      doc.rect(cx, curY, w, rowHeight, 'S');
      cx += w;
    }

    // cell text
    const font = isHeader ? 'helvetica' : 'helvetica';
    const style = isHeader ? 'bold' : 'normal';
    const sz = isHeader ? 9 : 8;
    setFont(doc, font, style, sz);
    textColor(doc, isHeader ? headerTextColor : NAVY);

    cx = x;
    for (let ci = 0; ci < cols.length; ci++) {
      const cellText = row[ci] ?? '';
      // center-align index column (#), left-align the rest
      const align: Alignment = ci === 0 || ci === 2 || ci === 3 ? 'center' : 'left';
      doc.text(cellText, cx + 1.5, curY + rowHeight / 2 + sz / 3.2, { align });
      cx += cols[ci];
    }

    curY += rowHeight;
  });

  return curY;
}

// ── Main Generator ───────────────────────────────────────────────────────────

export async function generateBulletinPdf(data: BulletinData): Promise<Buffer | null> {
  try {
    const doc = new jsPDF({ unit: 'mm', format: 'a4' });
    let y = 10;

    // ── 1. HEADER SECTION (top ~60 mm) ────────────────────────────────────

    // Republic du Tchad
    setFont(doc, 'helvetica', 'normal', 8);
    textColor(doc, LIGHT_GRAY);
    doc.text('REPUBLIC DU TCHAD', PAGE_W / 2, y, { align: 'center' });
    y += 4;
    doc.text('Unite - Travail - Progres', PAGE_W / 2, y, { align: 'center' });
    y += 8;

    // Logo (left) + School name (right of logo or centered)
    let textX = MARGIN_LEFT;
    if (data.school.logo) {
      try {
        doc.addImage(data.school.logo, 'PNG', MARGIN_LEFT, y - 4, 20, 20);
        textX = MARGIN_LEFT + 24;
      } catch {
        // logo failed to load – skip
      }
    }

    const schoolNameX = data.school.logo ? textX : PAGE_W / 2;
    const schoolAlign: Alignment = data.school.logo ? 'left' : 'center';

    setFont(doc, 'helvetica', 'bold', 14);
    textColor(doc, NAVY);
    doc.text(data.school.name, schoolNameX, y + 3, { align: schoolAlign });
    y += 8;

    setFont(doc, 'helvetica', 'normal', 9);
    textColor(doc, LIGHT_GRAY);
    const infoX = data.school.logo ? textX : PAGE_W / 2;
    const infoAlign: Alignment = data.school.logo ? 'left' : 'center';
    doc.text(data.school.address, infoX, y, { align: infoAlign });
    y += 4;
    doc.text(`Tel: ${data.school.phone}  |  ${data.school.email}`, infoX, y, { align: infoAlign });
    y += 6;

    // Separator line
    drawColorLine(doc, MARGIN_LEFT, y, PAGE_W - MARGIN_RIGHT, LINE_COLOR);
    y += 6;

    // ── 2. BULLETIN TITLE ──────────────────────────────────────────────────

    setFont(doc, 'helvetica', 'bold', 12);
    textColor(doc, NAVY);
    doc.text('BULLETIN DE NOTES', PAGE_W / 2, y, { align: 'center' });
    y += 4;
    setFont(doc, 'helvetica', 'normal', 9);
    textColor(doc, LIGHT_GRAY);
    doc.text(data.period, PAGE_W / 2, y, { align: 'center' });
    y += 8;

    // ── 3. STUDENT INFO TABLE ──────────────────────────────────────────────

    const infoCols = [36, CONTENT_W - 36];
    const infoRows = [
      ['Nom', data.student.lastName],
      ['Prenom', data.student.firstName],
      ['Classe', data.student.class],
      ['Matricule', data.student.matricule],
      ['Annee scolaire', data.academicYear],
    ];

    let cx = MARGIN_LEFT;
    for (const [label, value] of infoRows) {
      setFont(doc, 'helvetica', 'bold', 9);
      textColor(doc, NAVY);
      doc.text(`${label} :`, cx, y, { align: 'left' });
      setFont(doc, 'helvetica', 'normal', 9);
      textColor(doc, GRAY);
      doc.text(value, cx + infoCols[0], y, { align: 'left' });
      y += 6;
    }
    y += 4;

    // ── 4. GRADES TABLE ────────────────────────────────────────────────────

    const gradeCols = [10, CONTENT_W - 10 - 18 - 20 - 60, 18, 20, 60]; // #, Matiere, Coeff, Note/20, Appreciation
    const gradeRows: string[][] = [
      ['#', 'Matiere', 'Coeff.', 'Note /20', 'Appreciation'],
    ];

    let totalCoeff = 0;
    let weightedSum = 0;

    data.grades.forEach((g, i) => {
      totalCoeff += g.coefficient;
      weightedSum += g.coefficient * g.value;
      gradeRows.push([
        String(i + 1),
        g.subject,
        String(g.coefficient),
        g.value.toFixed(2),
        g.observation,
      ]);
    });

    // Summary rows
    const avg = totalCoeff > 0 ? weightedSum / totalCoeff : 0;
    let mention = 'Insuffisant';
    if (avg >= 16) mention = 'Tres Bien';
    else if (avg >= 14) mention = 'Bien';
    else if (avg >= 12) mention = 'Assez Bien';
    else if (avg >= 10) mention = 'Passable';

    gradeRows.push(['', 'Total des coefficients', String(totalCoeff), '', '']);
    gradeRows.push(['', 'Moyenne generale', '', avg.toFixed(2) + ' /20', mention]);

    y = drawTable(doc, MARGIN_LEFT, y, gradeCols, gradeRows, 8);
    y += 8;

    // ── 5. FOOTER SECTION ──────────────────────────────────────────────────

    // Rank
    setFont(doc, 'helvetica', 'normal', 9);
    textColor(doc, NAVY);
    doc.text(
      `Rang: ${ordinalFrench(data.rank)}e sur ${data.totalStudents} eleves`,
      MARGIN_LEFT,
      y,
      { align: 'left' },
    );

    // Class average
    doc.text(
      `Moyenne de la classe: ${data.classAverage.toFixed(2)} /20`,
      PAGE_W - MARGIN_RIGHT,
      y,
      { align: 'right' },
    );
    y += 5;

    // Date
    const today = new Date();
    const dateStr = today.toLocaleDateString('fr-FR', {
      day: 'numeric',
      month: 'long',
      year: 'numeric',
    });
    setFont(doc, 'helvetica', 'italic', 8);
    textColor(doc, LIGHT_GRAY);
    doc.text(`Fait le ${dateStr}`, PAGE_W / 2, y, { align: 'center' });
    y += 15;

    // Signature lines
    const signY = y;

    // Left: Le Principal
    setFont(doc, 'helvetica', 'bold', 9);
    textColor(doc, NAVY);
    doc.text('Le Principal', MARGIN_LEFT + 20, signY, { align: 'center' });
    doc.setDrawColor(GRAY);
    doc.setLineWidth(0.2);
    doc.line(MARGIN_LEFT, signY + 2, MARGIN_LEFT + 40, signY + 2);

    // Right: stamp
    if (data.school.stamp) {
      try {
        doc.addImage(data.school.stamp, 'PNG', PAGE_W - MARGIN_RIGHT - 30, signY - 15, 30, 30);
      } catch {
        // stamp failed – skip
      }
    }

    // ── Output ─────────────────────────────────────────────────────────────

    const arrayBuffer = doc.output('arraybuffer');
    return Buffer.from(arrayBuffer);
  } catch (error) {
    console.error('[PDF Generator] Failed to generate bulletin PDF:', error);
    return null;
  }
}

// ── Utility ───────────────────────────────────────────────────────────────────

/** Simple French ordinal helper (1er → 1, 2e → 2, etc.) */
function ordinalFrench(n: number): string {
  if (n === 1) return '1er';
  return String(n);
}
