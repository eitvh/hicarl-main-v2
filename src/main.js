import {createIcons, MapPin, Moon, Sun, BookMarked, ChevronRight, UserRound, LogOut, ChevronDown, PanelsTopLeft, Clock3, ShieldCheck, X} from 'lucide'
import {initAccount} from './account'
import {initMusic} from './music'
import {initPreviews} from './header'
import {reduced} from './scene'

createIcons({icons:{MapPin, Moon, Sun, BookMarked, ChevronRight, UserRound, LogOut, ChevronDown, PanelsTopLeft, Clock3, ShieldCheck, X}})
initAccount()
initMusic(document.querySelector('#music'))
initPreviews()
import('./buttons').then(({initButtons})=>initButtons(reduced))
