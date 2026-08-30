import React from 'react';

interface Step {
  label: string;
  number: number;
}

interface StepperProps {
  steps: Step[];
  currentStep: number;
}

export const Stepper: React.FC<StepperProps> = ({ steps, currentStep }) => {
  return (
    <div className="flex items-center w-full">
      {steps.map((step, index) => {
        const isCompleted = step.number < currentStep;
        const isCurrent = step.number === currentStep;
        const isFuture = step.number > currentStep;
        const isLast = index === steps.length - 1;

        return (
          <React.Fragment key={step.number}>
            <div className="flex flex-col items-center">
              <div
                className={[
                  'w-8 h-8 rounded-full flex items-center justify-center text-sm font-semibold transition-colors duration-150',
                  isCompleted
                    ? 'bg-campus-green text-white'
                    : isCurrent
                      ? 'bg-campus-blue text-white'
                      : 'bg-gray-200 text-gray-500',
                ].join(' ')}
              >
                {isCompleted ? (
                  <svg width="16" height="16" viewBox="0 0 16 16" fill="none">
                    <path d="M4 8l3 3 5-6" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
                  </svg>
                ) : (
                  step.number
                )}
              </div>
              <span
                className={[
                  'mt-2 text-xs whitespace-nowrap',
                  isCurrent ? 'font-semibold text-campus-blue' : 'text-campus-gray-dark',
                ].join(' ')}
              >
                {step.label}
              </span>
            </div>
            {!isLast && (
              <div
                className={[
                  'flex-1 h-0.5 mb-6 mx-2 transition-colors duration-150',
                  step.number < currentStep ? 'bg-campus-green' : 'bg-gray-200',
                ].join(' ')}
              />
            )}
          </React.Fragment>
        );
      })}
    </div>
  );
};
