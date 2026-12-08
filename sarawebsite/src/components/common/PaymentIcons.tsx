/**
 * Payment methods accepted at the showrooms (the website itself takes no payments).
 * Small 38×24 badges; Visa and Mastercard use the standard card marks, RuPay and UPI are
 * simple text badges.
 */
const badge = 'h-6 w-[38px] shrink-0';

function Visa() {
  return (
    <svg className={badge} viewBox="0 0 38 24" role="img" aria-label="Visa">
      <rect width="38" height="24" rx="3" fill="#1532CB" />
      <path
        d="M29.59 10.22h-.31c-.43 1.05-.74 1.58-1.06 3.16h2.01c-.32-1.58-.32-2.32-.64-3.16zm3.06 6.22h-1.79c-.11 0-.11 0-.21-.1l-.21-.95-.11-.21H27.8c-.11 0-.21 0-.21.21l-.32.95c0 .1-.1.1-.1.1h-2.22l.21-.53 3.06-7.17c0-.53.32-.74.85-.74h1.58c.11 0 .21 0 .21.21l1.48 6.86c.1.42.21.74.21 1.16.1.1.1.1.1.21zM18.51 16.13l.42-1.9c.11 0 .21.1.21.1.74.32 1.48.53 2.22.42.21 0 .53-.1.74-.21.53-.21.53-.74.1-1.16-.21-.21-.53-.32-.84-.53-.42-.21-.85-.42-1.16-.74-1.27-1.05-.85-2.53-.11-3.27.63-.42.95-.84 1.79-.84 1.27 0 2.64 0 3.27.21h.11c-.11.63-.21 1.16-.42 1.8-.53-.21-1.06-.42-1.58-.42-.32 0-.63 0-.95.1-.21 0-.32.11-.42.21-.21.21-.21.53 0 .74l.53.42c.42.21.84.42 1.16.63.53.32 1.06.85 1.16 1.48.21.95-.1 1.79-.95 2.43-.53.42-.74.63-1.48.63-1.48 0-2.64.11-3.59-.21-.11.21-.11.21-.21.1zm-3.69.31c.1-.74.1-.74.21-1.05.53-2.33 1.05-4.75 1.48-7.07.1-.21.1-.32.31-.32h1.9c-.21 1.27-.42 2.22-.74 3.38-.32 1.58-.63 3.17-1.06 4.75 0 .21-.1.21-.31.21l-1.79.1zM5 8.21C5 8.11 5.21 8 5.32 8h3.59c.53 0 .95.32 1.05.84l.95 4.65c0 .1 0 .1.11.21 0-.11.1-.11.1-.11l2.22-5.38c-.11-.11 0-.21.1-.21h2.22c0 .11 0 .11-.11.21l-3.27 7.7c-.11.21-.11.32-.21.42-.11.11-.32 0-.53 0H9.96c-.11 0-.21 0-.21-.21L8.06 9.58c-.21-.21-.53-.53-.95-.63-.63-.32-1.79-.53-2.01-.53L5 8.21z"
        fill="#fff"
      />
    </svg>
  );
}

function Mastercard() {
  return (
    <svg className={badge} viewBox="0 0 38 24" role="img" aria-label="Mastercard">
      <rect width="38" height="24" rx="3" fill="#232323" />
      <circle cx="14.64" cy="11.64" r="7.64" fill="#EB001B" />
      <circle cx="23.36" cy="11.64" r="7.64" fill="#F79E1B" />
      <path d="M22.27 11.64c0-2.62-1.31-4.91-3.27-6.22-1.96 1.42-3.27 3.71-3.27 6.22s1.31 4.91 3.27 6.22c1.96-1.31 3.27-3.6 3.27-6.22z" fill="#FF5F00" />
    </svg>
  );
}

function TextBadge({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <svg className={badge} viewBox="0 0 38 24" role="img" aria-label={label}>
      <rect width="38" height="24" rx="3" fill="#fff" />
      {children}
    </svg>
  );
}

const RuPay = () => (
  <TextBadge label="RuPay">
    <text x="19" y="15.5" textAnchor="middle" fontFamily="Arial, sans-serif" fontSize="9" fontWeight="700" fontStyle="italic">
      <tspan fill="#0B4C8C">Ru</tspan>
      <tspan fill="#F37021">Pay</tspan>
    </text>
  </TextBadge>
);

const Upi = () => (
  <TextBadge label="UPI">
    <text x="19" y="15.5" textAnchor="middle" fontFamily="Arial, sans-serif" fontSize="9.5" fontWeight="700" fontStyle="italic" fill="#3D3D3D">
      UPI
    </text>
    <path d="M30 7l3 5-3 5z" fill="#F37021" />
    <path d="M32 7l3 5-3 5z" fill="#0E8F3E" />
  </TextBadge>
);

export function PaymentIcons({ className }: { className?: string }) {
  return (
    <div className={`flex flex-wrap items-center justify-center gap-3 ${className ?? ''}`}>
      <span className="text-xs text-on-dark-muted">We accept in showroom</span>
      <ul className="flex flex-wrap items-center gap-2" aria-label="Payment methods accepted in showroom">
        {[Visa, Mastercard, RuPay, Upi].map((Icon, i) => (
          <li key={i} className="overflow-hidden rounded-[3px] shadow-sm">
            <Icon />
          </li>
        ))}
      </ul>
    </div>
  );
}
