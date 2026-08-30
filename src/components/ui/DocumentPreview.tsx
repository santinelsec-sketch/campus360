import React from 'react';

interface DocumentPreviewProps {
  type: 'bulletin' | 'card';
  schoolName: string;
  schoolAddress: string;
  schoolPhone: string;
  schoolEmail: string;
  academicYear: string;
  logo?: string | null;
  stamp?: string | null;
}

export const DocumentPreview: React.FC<DocumentPreviewProps> = ({
  type,
  schoolName,
  schoolAddress,
  schoolPhone,
  schoolEmail,
  academicYear,
  logo,
  stamp,
}) => {
  const Header: React.FC = () => (
    <div className="flex items-start gap-4 pb-4 border-b border-gray-300">
      <div className="w-16 h-16 bg-gray-100 border border-gray-200 rounded flex items-center justify-center shrink-0">
        {logo ? (
          <img src={logo} alt="Logo" className="w-14 h-14 object-contain" />
        ) : (
          <svg width="24" height="24" viewBox="0 0 24 24" fill="none">
            <rect x="3" y="3" width="18" height="18" rx="2" stroke="#9CA3AF" strokeWidth="1.5" />
            <circle cx="12" cy="10" r="3" stroke="#9CA3AF" strokeWidth="1.5" />
            <path d="M7 20v-1a5 5 0 0110 0v1" stroke="#9CA3AF" strokeWidth="1.5" />
          </svg>
        )}
      </div>
      <div className="flex-1 text-center">
        <p className="text-[10px] text-campus-gray-dark uppercase tracking-wider">République du Cameroun</p>
        <h2 className="text-sm font-bold text-gray-900 mt-0.5">{schoolName || 'Nom de l\'établissement'}</h2>
        <p className="text-[10px] text-campus-gray-dark mt-0.5">{schoolAddress || 'Adresse de l\'établissement'}</p>
        <p className="text-[10px] text-campus-gray-dark">{schoolPhone}{schoolEmail ? ` / ${schoolEmail}` : ''}</p>
      </div>
      <div className="w-16 shrink-0" />
    </div>
  );

  if (type === 'bulletin') {
    return (
      <div className="bg-gray-100 p-6 flex justify-center">
        <div className="bg-white border border-gray-200 shadow-card w-full max-w-[210mm]" style={{ aspectRatio: '210/297' }}>
          <div className="p-8 h-full flex flex-col">
            <Header />

            <div className="text-center mt-6 mb-4">
              <h3 className="text-base font-bold text-campus-blue uppercase">Bulletin de notes</h3>
              <p className="text-[10px] text-campus-gray-dark mt-1">Année scolaire : {academicYear || '2024-2025'}</p>
            </div>

            <div className="grid grid-cols-2 gap-x-8 gap-y-1 text-[11px] mb-4 px-2">
              <div className="flex gap-1"><span className="font-medium text-gray-700">Élève :</span><span className="text-gray-500">Nom Prénom</span></div>
              <div className="flex gap-1"><span className="font-medium text-gray-700">Classe :</span><span className="text-gray-500">6ème A</span></div>
              <div className="flex gap-1"><span className="font-medium text-gray-700">Matricule :</span><span className="text-gray-500">00001</span></div>
              <div className="flex gap-1"><span className="font-medium text-gray-700">Effectif :</span><span className="text-gray-500">45 élèves</span></div>
              <div className="flex gap-1"><span className="font-medium text-gray-700">Sequence :</span><span className="text-gray-500">1er Trimestre</span></div>
            </div>

            <table className="w-full text-[10px] border border-gray-300 mb-auto">
              <thead>
                <tr className="bg-gray-50">
                  <th className="border border-gray-300 px-2 py-1.5 text-left font-medium text-gray-700">N°</th>
                  <th className="border border-gray-300 px-2 py-1.5 text-left font-medium text-gray-700">Matière</th>
                  <th className="border border-gray-300 px-2 py-1.5 text-center font-medium text-gray-700">Note /20</th>
                  <th className="border border-gray-300 px-2 py-1.5 text-center font-medium text-gray-700">Coeff.</th>
                  <th className="border border-gray-300 px-2 py-1.5 text-center font-medium text-gray-700">Rang</th>
                  <th className="border border-gray-300 px-2 py-1.5 text-center font-medium text-gray-700">Appr.</th>
                </tr>
              </thead>
              <tbody>
                {['Français', 'Mathématiques', 'Anglais', 'Histoire-Géo', 'Sciences'].map((matiere, i) => (
                  <tr key={i} className={i % 2 === 0 ? 'bg-white' : 'bg-gray-50/50'}>
                    <td className="border border-gray-300 px-2 py-1.5 text-gray-600">{i + 1}</td>
                    <td className="border border-gray-300 px-2 py-1.5 text-gray-800 font-medium">{matiere}</td>
                    <td className="border border-gray-300 px-2 py-1.5 text-center text-gray-600">--</td>
                    <td className="border border-gray-300 px-2 py-1.5 text-center text-gray-600">--</td>
                    <td className="border border-gray-300 px-2 py-1.5 text-center text-gray-600">--</td>
                    <td className="border border-gray-300 px-2 py-1.5 text-center text-gray-600">--</td>
                  </tr>
                ))}
              </tbody>
              <tfoot>
                <tr className="bg-gray-50 font-medium">
                  <td colSpan={2} className="border border-gray-300 px-2 py-1.5 text-gray-700">Moyenne générale</td>
                  <td className="border border-gray-300 px-2 py-1.5 text-center text-gray-600">-- /20</td>
                  <td colSpan={3} className="border border-gray-300 px-2 py-1.5 text-center text-gray-600">Rang : -- / 45</td>
                </tr>
              </tfoot>
            </table>

            <div className="flex justify-between items-end mt-6 pt-4 border-t border-gray-300">
              <div className="text-center">
                <p className="text-[10px] text-campus-gray-dark mb-8">Le / /20</p>
                <p className="text-[10px] font-medium text-gray-700 border-t border-gray-300 pt-1 px-4">Le Chef d'établissement</p>
              </div>
              {stamp && (
                <div className="w-20 h-20 opacity-60">
                  <img src={stamp} alt="Cachet" className="w-full h-full object-contain" />
                </div>
              )}
              <div className="text-center">
                <p className="text-[10px] text-campus-gray-dark mb-8">Le / /20</p>
                <p className="text-[10px] font-medium text-gray-700 border-t border-gray-300 pt-1 px-4">Le Professeur principal</p>
              </div>
            </div>
          </div>
        </div>
      </div>
    );
  }

  // type === 'card'
  return (
    <div className="bg-gray-100 p-6 flex justify-center">
      <div className="bg-white border border-gray-200 shadow-card w-full max-w-[90mm]">
        <div className="p-6">
          <Header />

          <div className="mt-4 mb-4 text-center">
            <h3 className="text-sm font-bold text-campus-blue uppercase">Carte scolaire</h3>
            <p className="text-[10px] text-campus-gray-dark mt-0.5">Année scolaire : {academicYear || '2024-2025'}</p>
          </div>

          <div className="flex gap-4 items-start">
            <div className="w-20 h-24 bg-gray-100 border border-gray-200 rounded flex items-center justify-center shrink-0">
              <svg width="32" height="32" viewBox="0 0 32 32" fill="none">
                <rect x="4" y="4" width="24" height="24" rx="2" stroke="#9CA3AF" strokeWidth="1.5" />
                <circle cx="16" cy="13" r="4" stroke="#9CA3AF" strokeWidth="1.5" />
                <path d="M8 27v-2a8 8 0 0116 0v2" stroke="#9CA3AF" strokeWidth="1.5" />
              </svg>
            </div>
            <div className="flex-1 text-[11px] space-y-1">
              <div className="flex gap-1"><span className="font-medium text-gray-700">Nom :</span><span className="text-gray-500">Nom de l'élève</span></div>
              <div className="flex gap-1"><span className="font-medium text-gray-700">Prénom :</span><span className="text-gray-500">Prénom de l'élève</span></div>
              <div className="flex gap-1"><span className="font-medium text-gray-700">Né(e) le :</span><span className="text-gray-500">-- / -- /----</span></div>
              <div className="flex gap-1"><span className="font-medium text-gray-700">Classe :</span><span className="text-gray-500">6ème A</span></div>
              <div className="flex gap-1"><span className="font-medium text-gray-700">Matricule :</span><span className="text-gray-500">00001</span></div>
            </div>
            <div className="w-16 h-16 bg-gray-100 border border-gray-200 rounded flex items-center justify-center shrink-0">
              <svg width="32" height="32" viewBox="0 0 32 32" fill="none">
                <rect x="4" y="4" width="24" height="24" rx="2" stroke="#D1D5DB" strokeWidth="1" strokeDasharray="4 2" />
                <path d="M11 21l4-4 3 3 3-5 4 6" stroke="#9CA3AF" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" />
              </svg>
            </div>
          </div>

          <div className="mt-4 pt-3 border-t border-gray-200 flex justify-between items-end">
            <p className="text-[9px] text-campus-gray-dark">
              Ce document est la propriété de {schoolName || "l'établissement"}. Toute contrefaçon est passible de poursuites.
            </p>
            {stamp && (
              <div className="w-16 h-16 opacity-50">
                <img src={stamp} alt="Cachet" className="w-full h-full object-contain" />
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
