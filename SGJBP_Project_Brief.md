# Sara Gandevikar Jewellery ERP (SGJBP): Project Brief

## 1. Project Overview
- **Business:** Jewellery (Gold, Diamond, Silver, Platinum, Coins)
- **System:** Multi-company, multi-branch Jewellery ERP
- **Scale:** 50,000+ products, દરેક product ના 5–10 photos
- **Records:** Customer information, Bills, Payments, Scheme records

## 2. Applications
1. Public Website (Next.js)
2. Jewellery Admin Panel (ERP Admin)
3. React Native Mobile App (Backend support સાથે)
4. NestJS API
5. WhatsApp Cloud API integration
6. n8n Automation
7. Redis (Cache / Queue)

## 3. Tech Stack
| Component | Technology |
|---|---|
| Backend | NestJS |
| Main Database | Supabase Pro PostgreSQL |
| Authentication | Supabase Auth (OTP) |
| Product Images | Cloudflare R2 |
| Private Documents | Cloudflare R2 |
| Image Processing | Sharp + WebP (NestJS Worker) |
| Image Delivery | Cloudflare CDN (custom domain) |
| Cache / Queue | Redis + BullMQ |
| Deployment | Docker Compose |
| Backup | Daily independent backup |

## 4. Server (VPS)
- **Plan:** KVM 8, 8 Cores, 32 GB RAM, 400 GB storage, ₹2,199/month
- આ VPS પર ચાલશે: Next.js website, Admin Panel, NestJS API, n8n, Redis, બધું Docker Compose દ્વારા

## 5. Domain / Subdomain Architecture
| Domain | Application |
|---|---|
| www.saragandevikaronline.com | Public website |
| admin.saragandevikaronline.com | ERP Admin |
| api.saragandevikaronline.com | NestJS API |
| images.saragandevikaronline.com | Cloudflare R2 public images |

## 6. Database
- Main database Supabase Pro PostgreSQL પર રહેશે
- Supabase RLS Policies લાગુ કરવી
- **Image metadata database માં ફક્ત આ રીતે (file નહીં):**

```json
{
  "product_id": "UUID",
  "image_url": "https://images.saragandevikaronline.com/gold/ring/001.webp",
  "storage_path": "gold/ring/001.webp",
  "is_primary": true,
  "display_order": 1
}
```

## 7. Authentication & Authorization
**Supabase Auth + NestJS RBAC બંને સાથે કામ કરશે.**

**Login workflow:**
1. Customer / Employee mobile number દાખલ કરે
2. Supabase Auth OTP મોકલે
3. User OTP verify કરે
4. Supabase JWT access token મળે
5. NestJS JWT signature અને claims verify કરે (Supabase asymmetric signing keys + JWKS દ્વારા)
6. NestJS database માંથી user role અને branch permissions લે
7. ફક્ત authorized request process થાય

**નિયમ:** Server-side authorization માટે ફક્ત decoded token data પર વિશ્વાસ ન કરવો; role/permission હંમેશા database માંથી ચકાસવા.

**Roles:**
| Role | Permission |
|---|---|
| Super Admin | All companies |
| Company Admin | Own company |
| Branch Manager | Assigned branch |
| Salesperson | Sales access |
| Cashier | Billing and payments |
| Accountant | Financial reports |
| Customer | Own profile and schemes |

## 8. File Storage: Cloudflare R2 (Final Decision)
**Decision:** બધી images અને documents શરૂઆતથી જ R2 પર, જેથી પછી migration ન કરવું પડે. Supabase Storage નો ઉપયોગ કરવાનો નથી.

**R2 પસંદ કરવાના કારણો:**
- Zero egress charges
- Storage $0.015/GB/month (Supabase extra $0.0213/GB)
- Cloudflare CDN + custom domain
- S3-compatible API (NestJS / React Native સાથે સરળ)
- Presigned URL દ્વારા browser/mobile માંથી direct upload
- Public અને Private બંને storage

**Free allowance (દર મહિને, one-time નથી):**
| Type | Free |
|---|---|
| Storage | 10 GB-month |
| Class A (Write/Upload) | 10 લાખ requests |
| Class B (Read/Download) | 1 કરોડ requests |
| Internet Egress | Unlimited free |

**Bucket structure:**
```
Cloudflare R2
├── sgjbp-products (Public)
│   ├── company-a/ (gold, diamond, silver, platinum)
│   └── company-b/
├── sgjbp-private (Private)
│   ├── certificates/
│   ├── customer-documents/
│   └── invoices/
└── sgjbp-backup (અલગ account / provider પર)
```

**Image versions (દરેક photo માટે):**
| Version | Resolution | Use |
|---|---|---|
| Thumbnail | 300×300 | Product listing |
| Medium | 800×800 | Product details |
| Original | 1600×1600 | Zoom / High-res |

R2 પોતે resize કરતું નથી, તેથી NestJS Worker + Sharp દ્વારા WebP variants બનશે.

**Image upload workflow:**
Admin/Staff → NestJS API (Auth + Validation + Presigned URL) → R2 (Original + WebP + Thumbnail) → Supabase PostgreSQL (URL + Product ID + Metadata) → Website/App (Cloudflare CDN દ્વારા display)

**Cost estimate:** 50,000 products × 5 photos × 500 KB ≈ 125 GB. પહેલા 10 GB free, બાકી 115 GB ≈ **$1.73/month** (thumbnails/variants સામેલ નથી, તેથી વાસ્તવિક size વધુ હશે).

## 9. Production Security & Backup
1. SSH password login બંધ, ફક્ત SSH keys
2. Firewall માં ફક્ત જરૂરી ports ખુલ્લા
3. Supabase RLS Policies
4. Database backup દરરોજ
5. VPS નો અલગ external backup
6. Payment અને Billing API માટે audit logs
7. n8n અને Admin Panel માટે અલગ authentication
8. `sgjbp-backup` અલગ account/provider પર
