import React from 'react';
import { resolveSemanticColor, useTheme } from '../theme/ThemeRuntime';
import ArrowLeft from 'lucide-react-native/icons/arrow-left';
import ArrowRight from 'lucide-react-native/icons/arrow-right';
import ArrowUpRight from 'lucide-react-native/icons/arrow-up-right';
import Accessibility from 'lucide-react-native/icons/accessibility';
import BookOpen from 'lucide-react-native/icons/book-open';
import BookOpenText from 'lucide-react-native/icons/book-open-text';
import Calculator from 'lucide-react-native/icons/calculator';
import ChartNoAxesColumnIncreasing from 'lucide-react-native/icons/chart-no-axes-column-increasing';
import Check from 'lucide-react-native/icons/check';
import CircleCheck from 'lucide-react-native/icons/circle-check';
import ChevronLeft from 'lucide-react-native/icons/chevron-left';
import CircleHelp from 'lucide-react-native/icons/circle-help';
import Clock3 from 'lucide-react-native/icons/clock-3';
import Cloud from 'lucide-react-native/icons/cloud';
import Eye from 'lucide-react-native/icons/eye';
import EyeOff from 'lucide-react-native/icons/eye-off';
import FileText from 'lucide-react-native/icons/file-text';
import Hash from 'lucide-react-native/icons/hash';
import House from 'lucide-react-native/icons/house';
import ImageIcon from 'lucide-react-native/icons/image';
import Info from 'lucide-react-native/icons/info';
import Layers from 'lucide-react-native/icons/layers';
import Lightbulb from 'lucide-react-native/icons/lightbulb';
import ListChecks from 'lucide-react-native/icons/list-checks';
import Monitor from 'lucide-react-native/icons/monitor';
import Moon from 'lucide-react-native/icons/moon';
import Plus from 'lucide-react-native/icons/plus';
import RotateCcw from 'lucide-react-native/icons/rotate-ccw';
import Ruler from 'lucide-react-native/icons/ruler';
import Search from 'lucide-react-native/icons/search';
import ScanLine from 'lucide-react-native/icons/scan-line';
import Settings from 'lucide-react-native/icons/settings';
import Sun from 'lucide-react-native/icons/sun';
import Trash2 from 'lucide-react-native/icons/trash-2';
import Upload from 'lucide-react-native/icons/upload';
import UserRound from 'lucide-react-native/icons/user-round';
import UserRoundPlus from 'lucide-react-native/icons/user-round-plus';
import UsersRound from 'lucide-react-native/icons/users-round';
import Settings2 from 'lucide-react-native/icons/settings-2';
import Volume2 from 'lucide-react-native/icons/volume-2';
import X from 'lucide-react-native/icons/x';

const iconByName = {
  'arrow-left': ArrowLeft,
  'arrow-right': ArrowRight,
  'arrow-up-right': ArrowUpRight,
  accessibility: Accessibility,
  'book-open': BookOpen,
  'book-open-text': BookOpenText,
  calculator: Calculator,
  'chart-no-axes-column-increasing': ChartNoAxesColumnIncreasing,
  check: Check,
  'circle-check': CircleCheck,
  'chevron-left': ChevronLeft,
  'circle-help': CircleHelp,
  'clock-3': Clock3,
  cloud: Cloud,
  eye: Eye,
  'eye-off': EyeOff,
  'file-text': FileText,
  hash: Hash,
  house: House,
  image: ImageIcon,
  info: Info,
  layers: Layers,
  lightbulb: Lightbulb,
  'list-checks': ListChecks,
  monitor: Monitor,
  moon: Moon,
  plus: Plus,
  'rotate-ccw': RotateCcw,
  ruler: Ruler,
  search: Search,
  'scan-line': ScanLine,
  settings: Settings,
  'settings-2': Settings2,
  sun: Sun,
  'trash-2': Trash2,
  upload: Upload,
  'volume-2': Volume2,
  'user-round': UserRound,
  'user-round-plus': UserRoundPlus,
  'users-round': UsersRound,
  x: X,
};

export default function AppIcon({
  name,
  size = 18,
  color = '#5d38bd',
  strokeWidth = 2,
}) {
  const theme = useTheme();
  const Icon = iconByName[name];
  if (!Icon) return null;

  return (
    <Icon
      size={size}
      color={resolveSemanticColor(color, 'icon', theme)}
      strokeWidth={strokeWidth}
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
    />
  );
}
