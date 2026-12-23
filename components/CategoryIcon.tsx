import {
  Award, Banknote, Coins, CreditCard, HandCoins, Heart, House, Landmark, Motorbike, PartyPopper, PiggyBank,
  HandHelping, Handshake, Shapes, ShoppingBag, Smartphone, Tag, Users, UtensilsCrossed,
} from 'lucide-react';
import { ROLE } from '@/lib/domain/categories';
import type { IconType } from './ui';

/** Biểu tượng gắn theo `order` (vai trò), nên đổi tên danh mục không làm mất biểu tượng. */
const ICON: Record<number, IconType> = {
  [ROLE.salary]: Banknote, [ROLE.overtime]: Award, [ROLE.otherIncome]: Coins,
  [ROLE.housing]: House, [ROLE.utilities]: Smartphone,
  [ROLE.food]: UtensilsCrossed, [ROLE.dating]: Heart, [ROLE.vehicle]: Motorbike, [ROLE.living]: ShoppingBag,
  [ROLE.friends]: Users, [ROLE.special]: PartyPopper, [ROLE.other]: Shapes,
  [ROLE.loanIn]: HandCoins, [ROLE.repay]: CreditCard, [ROLE.deposit]: PiggyBank, [ROLE.withdraw]: Landmark,
  [ROLE.holdIn]: Handshake, [ROLE.holdOut]: HandHelping,
};

export function CategoryIcon({ order, size = 20, strokeWidth = 2, className }: {
  order: number; size?: number; strokeWidth?: number; className?: string;
}) {
  const I = ICON[order] ?? Tag;
  return <I size={size} strokeWidth={strokeWidth} className={className} />;
}
