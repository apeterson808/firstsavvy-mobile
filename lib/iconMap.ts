import type { FC } from 'react';
import type { LucideProps } from 'lucide-react-native';
import {
  Apple, Baby, Backpack, Bath, BicepsFlexed, Bed, Bird, Bike, Bone, Book, BookOpen,
  BrainCircuit, Brush, Bus, Calculator, Camera, Car, Cat, ChefHat, Dumbbell,
  CircleDollarSign, Clipboard, Clock, Cloud, Coffee, Coins, Cookie, CookingPot,
  Crosshair, Crown, Dog, Drama, Droplets, Egg, Flame, Flower2, Gamepad2, Gift,
  Glasses, GraduationCap, Headphones, Heart, Home, IceCreamCone, Laptop, Layers,
  Leaf, Lightbulb, List, Medal, Mic, Moon, Mountain, Music, Paintbrush, Palette,
  PawPrint, Pencil, PersonStanding, Piano, Pizza, Plane, Puzzle, Rainbow, Rocket,
  School, Scissors, Shirt, ShoppingBag, ShoppingCart, Shrub, Smile, Snowflake,
  Soup, Sparkles, Sprout, Star, Sun, Swords, Target, TestTube, Toilet, TreePine,
  Trash2, Trophy, Tv, Umbrella, Utensils, Volleyball, Waves, Wind, Wrench, Zap,
} from 'lucide-react-native';

// Shared task/reward icon map — same icon names the parent screens save.
export const ICON_MAP: Record<string, FC<LucideProps>> = {
  Music, Bed, Zap, Utensils, Trash2, BookOpen, Dumbbell, Bike,
  ShoppingCart, Dog, Brush, Heart, Leaf, Sun, Moon, Smile,
  Gamepad2, Bath, Star, Gift,
  Apple, Baby, Backpack, BicepsFlexed, Bird, Bone, Book, BrainCircuit,
  Bus, Calculator, Camera, Car, Cat, ChefHat, CircleDollarSign, Clipboard,
  Clock, Cloud, Coffee, Coins, Cookie, CookingPot, Crosshair, Crown,
  Drama, Droplets, Egg, Flame, Flower2, Glasses, GraduationCap,
  Headphones, Home, IceCreamCone, Laptop, Layers, Lightbulb, List,
  Medal, Mic, Mountain, Paintbrush, Palette, PawPrint,
  Pencil, PersonStanding, Piano, Pizza, Plane, Puzzle, Rainbow,
  Rocket, School, Scissors, Shirt, Shrub, Snowflake, Soup,
  Sparkles, Sprout, Swords, Target, TestTube, Toilet, TreePine,
  Trophy, Tv, Umbrella, Volleyball, Waves, Wind, Wrench,
  ShoppingBag,
};
