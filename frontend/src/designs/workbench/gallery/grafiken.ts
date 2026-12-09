/**
 * The sections of "Elemente" with graphics (``../../graphics``): Grafiken (nexdesign's own), Menschen, Emoji and the
 * filled and duotone icons. Their data lives beside them and loads with the side part.
 */
import { GRAPHIC_SECTIONS } from '../../graphics/gallery'
import { registerSection } from '../gallery'

for (const { order, ...section } of GRAPHIC_SECTIONS) registerSection(section, order)
