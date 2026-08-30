import React from 'react';

interface PricingCardProps {
  name: string;
  price: number;
  duration: string;
  badge?: string;
  selected?: boolean;
  onSelect: () => void;
  features?: string[];
}

export const PricingCard: React.FC<PricingCardProps> = ({
  name,
  price,
  duration,
  badge,
  selected = false,
  onSelect,
  features = [],
}) => {
  return (
    <div
      onClick={onSelect}
      className={[
        'relative bg-white rounded-xl border-2 p-6 transition-colors duration-150 cursor-pointer',
        selected
          ? 'border-campus-green shadow-card-hover'
          : 'border-gray-200 shadow-card hover:shadow-card-hover',
      ].join(' ')}
    >
      {badge && (
        <span className="absolute -top-3 left-1/2 -translate-x-1/2 bg-campus-green text-white text-xs font-medium px-3 py-1 rounded-full">
          {badge}
        </span>
      )}

      {selected && (
        <div className="absolute top-4 right-4 w-6 h-6 rounded-full bg-campus-green flex items-center justify-center">
          <svg width="14" height="14" viewBox="0 0 14 14" fill="none">
            <path d="M3 7l3 3 5-6" stroke="white" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
          </svg>
        </div>
      )}

      <h3 className="text-lg font-semibold text-gray-900 mb-1">{name}</h3>

      <div className="mb-4">
        <span className="text-3xl font-bold text-campus-blue">{price.toLocaleString('fr-FR')}</span>
        <span className="text-sm text-campus-gray-dark ml-1">FCFA / {duration}</span>
      </div>

      {features.length > 0 && (
        <ul className="space-y-2 mb-6">
          {features.map((feature, index) => (
            <li key={index} className="flex items-start gap-2 text-sm text-gray-600">
              <svg className="w-4 h-4 text-campus-green mt-0.5 shrink-0" viewBox="0 0 16 16" fill="none">
                <path d="M4 8l3 3 5-6" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
              </svg>
              {feature}
            </li>
          ))}
        </ul>
      )}

      <button
        type="button"
        onClick={(e) => {
          e.stopPropagation();
          onSelect();
        }}
        className={[
          'w-full py-2.5 rounded-lg text-sm font-medium transition-colors duration-150',
          selected
            ? 'bg-campus-green text-white hover:bg-green-700'
            : 'border-2 border-campus-blue text-campus-blue hover:bg-campus-blue/5',
        ].join(' ')}
      >
        {selected ? 'Sélectionné' : 'Choisir ce forfait'}
      </button>
    </div>
  );
};
