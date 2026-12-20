import React, {
  Suspense,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import { Canvas } from '@react-three/fiber';
import { AnimatePresence, motion } from 'framer-motion';
import {
  Armchair,
  ArrowDown,
  ArrowLeft,
  ArrowRight,
  ArrowUp,
  ArrowUpDown,
  BookOpen,
  Boxes,
  Building2,
  CheckCircle2,
  Compass,
  Eye,
  Filter,
  Heart,
  Home,
  KeyRound,
  Layers,
  LocateFixed,
  LogOut,
  MapPin,
  Maximize2,
  Menu,
  Minimize2,
  Navigation,
  PanelLeftClose,
  PanelLeftOpen,
  PanelRightClose,
  PanelRightOpen,
  RotateCcw,
  Search,
  Sparkles,
  User,
  Users,
  Video,
  Volume2,
  VolumeX,
  X,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import { useLibrary } from '../../context/LibraryContext';
import { searchBooksQuery } from '../../services/libraryService';
import type {
  Book,
  BookshelfData,
  CameraMode,
  CharacterAnimState,
  SeatRecord,
  Vector3Data,
} from '../../types/library';
import {
  buildNavigationGrid,
  findNavigationPath,
} from '../../utils/pathfinding';
import {
  ELEVATOR_LOBBY_Z,
  ELEVATOR_SHAFT_POS,
  computeShelfStandoffPosition,
  findZoneAtPosition,
  getFloorFromY,
  getFloorY,
} from '../../utils/spatial';
import { isWebGLSupported } from '../../utils/webgl';
import { BookCoverArtwork } from '../common/BookCoverArtwork';
import { BookshelfUnit } from '../three/BookshelfUnit';
import { ElevatorAndStairs } from '../three/ElevatorAndStairs';
import { LibrarianCharacter } from '../three/LibrarianCharacter';
import { LibraryBuilding } from '../three/LibraryBuilding';
import { LibraryFurniture } from '../three/LibraryFurniture';
import { NavigationPath3D } from '../three/NavigationPath3D';
import { OtherStudentsLayer } from '../three/OtherStudentsLayer';
import { CheckInModal } from './CheckInModal';
import { CheckoutModal } from './CheckoutModal';
import { ElevatorPanelModal } from './ElevatorPanelModal';
import { MiniMap2D } from './MiniMap2D';
import { ReturnBooksModal } from './ReturnBooksModal';
import { SeatBookingModal } from './SeatBookingModal';
import { TakeBookFloatingPanel } from './TakeBookFloatingPanel';

interface PendingStage {
  type: 'book' | 'seat' | 'zone' | 'elevator' | 'exit_desk' | 'return_desk';
  targetFloor: 1 | 2;
  targetPos: Vector3Data;
  facingAngle: number | null;
  book?: Book;
  seat?: SeatRecord;
}

export const VirtualLibraryView: React.FC = () => {
  const {
    state,
    session,
    activeVisit,
    assignedSeat,
    heldBooks,
    setActiveView,
    openAuthModal,
    pendingGuideBookId,
    clearPendingGuideBook,
    pendingGuideSeatCode,
    clearPendingGuideSeat,
    initial3DSearchQuery,
    setInitial3DSearchQuery,
    moveElevator,
    markSeated,
    markStandUp,
    broadcastMyActorState,
    recordSearch,
    recordBookView,
    toggleFavoriteBook,
    requestReservation,
  } = useLibrary();

  const containerRef = useRef<HTMLDivElement>(null);
  const webglOk = useMemo(() => isWebGLSupported(), []);

  const navGridFloor1 = useMemo(
    () => buildNavigationGrid(state.layout, 1),
    [state.layout]
  );
  const navGridFloor2 = useMemo(
    () => buildNavigationGrid(state.layout, 2),
    [state.layout]
  );

  // Loading Stage Banner
  const [sceneReady, setSceneReady] = useState(false);
  const [loadingStep, setLoadingStep] = useState(0);
  const [showWelcomeSplash, setShowWelcomeSplash] = useState(true);

  // Responsive viewport & orientation tracking (without remounting Canvas)
  const [viewport, setViewport] = useState(() => {
    const w = typeof window !== 'undefined' ? window.innerWidth : 1280;
    const h = typeof window !== 'undefined' ? window.innerHeight : 800;
    const touch =
      typeof window !== 'undefined' &&
      ('ontouchstart' in window || navigator.maxTouchPoints > 0);
    return {
      isCompact: w < 1024 || h <= 520,
      isShortLandscape: w > h && h <= 520,
      isTouch: touch,
    };
  });

  // UI Panels & Modals (auto-collapsed on compact/landscape phones so 3D viewport stays open)
  const [leftOpen, setLeftOpen] = useState(
    () => typeof window !== 'undefined' && window.innerWidth >= 1024 && window.innerHeight > 520
  );
  const [rightOpen, setRightOpen] = useState(
    () => typeof window !== 'undefined' && window.innerWidth >= 1024 && window.innerHeight > 520
  );
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [showZoneLabels, setShowZoneLabels] = useState(true);
  const [checkInOpen, setCheckInOpen] = useState(false);
  const [seatModalOpen, setSeatModalOpen] = useState(false);
  const [elevatorModalOpen, setElevatorModalOpen] = useState(false);
  const [checkoutModalOpen, setCheckoutModalOpen] = useState(false);
  const [returnModalOpen, setReturnModalOpen] = useState(false);
  const [takePanelDismissed, setTakePanelDismissed] = useState(false);
  const [actionAnim, setActionAnim] = useState<
    'picking_book' | 'handover_book' | null
  >(null);
  const [previewSeat, setPreviewSeat] = useState<SeatRecord | null>(null);

  // Subtle Ambient Sound State
  const [ambientPlaying, setAmbientPlaying] = useState(false);
  const audioCtxRef = useRef<AudioContext | null>(null);

  // Search & Filter
  const [searchQuery, setSearchQuery] = useState(initial3DSearchQuery);
  const [selectedCategory, setSelectedCategory] = useState<string>('All');
  const [floorFilter, setFloorFilter] = useState<'all' | 1 | 2>('all');
  const [selectedBook, setSelectedBook] = useState<Book | null>(null);
  const [selectedShelf, setSelectedShelf] = useState<BookshelfData | null>(null);
  const [toastMsg, setToastMsg] = useState<string | null>(null);

  // Character & Cross-Floor Navigation State
  const [cameraMode, setCameraMode] = useState<CameraMode>('third-person');
  const [charPos, setCharPos] = useState<Vector3Data>({ x: 0, y: 0, z: 14.8 });
  const [charYaw, setCharYaw] = useState<number>(Math.PI);
  const [waypoints, setWaypoints] = useState<Vector3Data[]>([]);
  const [destination, setDestination] = useState<Vector3Data | null>(null);
  const [targetFacingAngle, setTargetFacingAngle] = useState<number | null>(null);
  const [targetBook, setTargetBook] = useState<Book | null>(null);
  const [guideType, setGuideType] = useState<
    'book' | 'seat' | 'zone' | 'desk' | null
  >(null);
  const [isGuiding, setIsGuiding] = useState(false);
  const [hasArrived, setHasArrived] = useState(false);
  const [isSeated, setIsSeated] = useState(false);
  const [resetSignal, setResetSignal] = useState(0);
  const [recenterSignal, setRecenterSignal] = useState(0);
  const [overviewSignal, setOverviewSignal] = useState(0);
  const [zoomDeltaSignal, setZoomDeltaSignal] = useState<{
    delta: number;
    id: number;
  } | null>(null);
  const [recenterPulse, setRecenterPulse] = useState(false);
  const [teleportTarget, setTeleportTarget] = useState<Vector3Data | null>(null);
  const [arrivalBanner, setArrivalBanner] = useState<{
    title: string;
    subtitle: string;
  } | null>(null);

  const pendingStageRef = useRef<PendingStage | null>(null);
  const searchInputRef = useRef<HTMLInputElement>(null);
  const sessionRestoredRef = useRef(false);
  const charPosRef = useRef<Vector3Data>(charPos);
  useEffect(() => {
    charPosRef.current = charPos;
  }, [charPos]);

  // Restore seated posture across page refreshes when session has isSeated=true
  useEffect(() => {
    if (sessionRestoredRef.current) return;
    if (activeVisit && assignedSeat && activeVisit.isSeated) {
      sessionRestoredRef.current = true;
      setTeleportTarget({ ...assignedSeat.position });
      setTargetFacingAngle(assignedSeat.facingYaw);
      setIsSeated(true);
    } else if (activeVisit) {
      sessionRestoredRef.current = true;
    }
  }, [activeVisit, assignedSeat]);

  // Multi-stage loading screen sequence
  useEffect(() => {
    const t1 = setTimeout(() => setLoadingStep(1), 450);
    const t2 = setTimeout(() => setLoadingStep(2), 950);
    const t3 = setTimeout(() => setShowWelcomeSplash(false), 1550);
    return () => {
      clearTimeout(t1);
      clearTimeout(t2);
      clearTimeout(t3);
    };
  }, []);

  useEffect(() => {
    if (initial3DSearchQuery) {
      setInitial3DSearchQuery('');
    }
  }, [initial3DSearchQuery, setInitial3DSearchQuery]);

  // Listen to resize & device orientation changes cleanly without reloading 3D Canvas
  useEffect(() => {
    const syncViewport = () => {
      const w = window.innerWidth;
      const h = window.innerHeight;
      const isShortLandscape = w > h && h <= 520;
      const isCompact = w < 1024 || h <= 520;
      const isTouch = 'ontouchstart' in window || navigator.maxTouchPoints > 0;
      setViewport({ isCompact, isShortLandscape, isTouch });
      if (isShortLandscape) {
        setLeftOpen(false);
        setRightOpen(false);
        setMobileMenuOpen(false);
      }
    };
    window.addEventListener('resize', syncViewport);
    window.addEventListener('orientationchange', syncViewport);
    return () => {
      window.removeEventListener('resize', syncViewport);
      window.removeEventListener('orientationchange', syncViewport);
    };
  }, []);

  const toggleLeftPanel = useCallback(() => {
    setLeftOpen((prev) => {
      const next = !prev;
      if (next && viewport.isCompact) {
        setRightOpen(false);
        setMobileMenuOpen(false);
      }
      return next;
    });
  }, [viewport.isCompact]);

  const toggleRightPanel = useCallback(() => {
    setRightOpen((prev) => {
      const next = !prev;
      if (next && viewport.isCompact) {
        setLeftOpen(false);
        setMobileMenuOpen(false);
      }
      return next;
    });
  }, [viewport.isCompact]);

  const triggerVirtualKey = useCallback((code: string, pressed: boolean) => {
    window.dispatchEvent(
      new KeyboardEvent(pressed ? 'keydown' : 'keyup', { code })
    );
  }, []);

  const showToast = useCallback((msg: string) => {
    setToastMsg(msg);
    setTimeout(() => setToastMsg(null), 4000);
  }, []);

  // Toggle gentle procedural WebAudio ambient pad
  const toggleAmbientAudio = useCallback(() => {
    if (ambientPlaying) {
      void audioCtxRef.current?.close();
      audioCtxRef.current = null;
      setAmbientPlaying(false);
      return;
    }
    try {
      const ctx = new AudioContext();
      const osc1 = ctx.createOscillator();
      const osc2 = ctx.createOscillator();
      const gain = ctx.createGain();
      osc1.type = 'sine';
      osc1.frequency.value = 174;
      osc2.type = 'triangle';
      osc2.frequency.value = 261.63;
      gain.gain.value = 0.015;
      osc1.connect(gain);
      osc2.connect(gain);
      gain.connect(ctx.destination);
      osc1.start();
      osc2.start();
      audioCtxRef.current = ctx;
      setAmbientPlaying(true);
    } catch {
      // Ignore WebAudio block
    }
  }, [ambientPlaying]);

  useEffect(() => {
    return () => {
      void audioCtxRef.current?.close();
    };
  }, []);

  const filteredBooks = useMemo(() => {
    let list = searchBooksQuery(state.books, searchQuery);
    if (selectedCategory !== 'All') {
      list = list.filter((b) => b.category === selectedCategory);
    }
    if (floorFilter !== 'all') {
      list = list.filter((b) => b.floorNumber === floorFilter);
    }
    return list;
  }, [state.books, searchQuery, selectedCategory, floorFilter]);

  const currentFloor = getFloorFromY(charPos.y);
  const currentZone = useMemo(
    () =>
      findZoneAtPosition(
        state.layout.zones,
        charPos.x,
        charPos.z,
        currentFloor
      ),
    [state.layout.zones, charPos.x, charPos.z, currentFloor]
  );

  const currentStudent = useMemo(
    () =>
      state.students.find((s) => s.studentId === session?.studentId) ??
      state.students[0],
    [session?.studentId, state.students]
  );

  // Core Cross-Floor Navigation Orchestrator (Floor 1 <-> Elevator <-> Floor 2)
  const navigateToTarget = useCallback(
    (params: {
      type: 'book' | 'seat' | 'zone' | 'elevator' | 'exit_desk' | 'return_desk';
      targetFloor: 1 | 2;
      targetPos: Vector3Data;
      facingAngle: number | null;
      book?: Book;
      seat?: SeatRecord;
    }) => {
      const curPos = charPosRef.current;
      const curFloor = getFloorFromY(curPos.y);
      const curGrid = curFloor === 2 ? navGridFloor2 : navGridFloor1;

      setIsSeated(false);
      setHasArrived(false);
      setArrivalBanner(null);
      setTakePanelDismissed(false);

      if (params.type === 'book' && params.book) {
        setTargetBook(params.book);
        setGuideType('book');
      } else if (params.type === 'seat' && params.seat) {
        setTargetBook(null);
        setPreviewSeat(params.seat);
        setGuideType('seat');
      } else if (
        params.type === 'exit_desk' ||
        params.type === 'return_desk'
      ) {
        setTargetBook(null);
        setGuideType('desk');
      } else {
        setTargetBook(null);
        setGuideType('zone');
      }

      if (curFloor === params.targetFloor) {
        pendingStageRef.current = null;
        if (params.type === 'exit_desk' || params.type === 'return_desk') {
          pendingStageRef.current = params;
        }
        const path = findNavigationPath(curGrid, curPos, params.targetPos);
        setWaypoints(path);
        setDestination(params.targetPos);
        setTargetFacingAngle(params.facingAngle);
        setIsGuiding(true);
        setCameraMode('third-person');
        return;
      }

      // Cross-floor: Stage 1 -> Walk to Elevator Lobby & step inside cabin
      pendingStageRef.current = params;
      const lobbyPoint: Vector3Data = {
        x: ELEVATOR_SHAFT_POS.x,
        y: getFloorY(curFloor),
        z: ELEVATOR_LOBBY_Z,
      };
      const cabinPoint: Vector3Data = {
        x: ELEVATOR_SHAFT_POS.x,
        y: getFloorY(curFloor),
        z: ELEVATOR_SHAFT_POS.z,
      };
      const pathToLobby = findNavigationPath(curGrid, curPos, lobbyPoint);
      setWaypoints([...pathToLobby, cabinPoint]);
      setDestination(cabinPoint);
      setTargetFacingAngle(0);
      setIsGuiding(true);
      setCameraMode('third-person');
      showToast(
        `Walking to Elevator to travel to Floor ${params.targetFloor}...`
      );
    },
    [navGridFloor1, navGridFloor2, showToast]
  );

  const startGuideToBook = useCallback(
    (book: Book) => {
      const shelf = state.layout.bookshelves.find(
        (s) => s.shelfId === book.shelfId
      );
      if (!shelf) return;
      const standoff = computeShelfStandoffPosition(shelf, 1.35);

      setSelectedBook(book);
      setSelectedShelf(shelf);
      setRightOpen(true);

      recordSearch(searchQuery || book.title, book);
      recordBookView(book.bookId);

      navigateToTarget({
        type: 'book',
        targetFloor: shelf.floorNumber,
        targetPos: standoff.position,
        facingAngle: standoff.facingAngle,
        book,
      });
    },
    [
      navigateToTarget,
      recordBookView,
      recordSearch,
      searchQuery,
      state.layout.bookshelves,
    ]
  );

  const startGuideToSeat = useCallback(
    (seat: SeatRecord) => {
      navigateToTarget({
        type: 'seat',
        targetFloor: seat.floorNumber,
        targetPos: {
          x: seat.position.x,
          y: seat.position.y,
          z: seat.position.z,
        },
        facingAngle: seat.facingYaw,
        seat,
      });
    },
    [navigateToTarget]
  );

  const handleUseElevatorToFloor = useCallback(
    (targetFloor: 1 | 2) => {
      const curFloor = getFloorFromY(charPosRef.current.y);
      if (curFloor === targetFloor) {
        showToast(`You are already on Floor ${targetFloor}.`);
        return;
      }
      navigateToTarget({
        type: 'elevator',
        targetFloor,
        targetPos: {
          x: ELEVATOR_SHAFT_POS.x,
          y: getFloorY(targetFloor),
          z: ELEVATOR_LOBBY_Z + 0.6,
        },
        facingAngle: 0,
      });
    },
    [navigateToTarget, showToast]
  );

  // Handle Arrival at Intermediate Elevator or Final Destination
  const handleArriveAtDestination = useCallback(async () => {
    const stage = pendingStageRef.current;
    const curFloor = getFloorFromY(charPosRef.current.y);

    if (stage && curFloor !== stage.targetFloor) {
      // Arrived inside elevator cabin -> run 8-state elevator cycle via MySQL/Socket.IO
      pendingStageRef.current =
        stage.type === 'exit_desk' || stage.type === 'return_desk'
          ? stage
          : null;
      setIsGuiding(false);
      showToast(`Elevator closing doors... Moving to Floor ${stage.targetFloor}`);

      try {
        if (state.elevatorState.currentFloor !== curFloor) {
          await moveElevator(curFloor);
        }
        await moveElevator(stage.targetFloor);
      } catch (err) {
        showToast(
          err instanceof Error
            ? err.message
            : 'Elevator is currently busy. Please retry.'
        );
        return;
      }

      // Character is already at target floor inside cabin (driven smoothly by cabinY)
      const targetY = getFloorY(stage.targetFloor);
      const cabinTop: Vector3Data = {
        x: ELEVATOR_SHAFT_POS.x,
        y: targetY,
        z: ELEVATOR_SHAFT_POS.z,
      };
      const lobbyOut: Vector3Data = {
        x: ELEVATOR_SHAFT_POS.x,
        y: targetY,
        z: ELEVATOR_LOBBY_Z,
      };

      const destGrid =
        stage.targetFloor === 2 ? navGridFloor2 : navGridFloor1;
      const nextPath = findNavigationPath(destGrid, lobbyOut, stage.targetPos);
      setWaypoints([cabinTop, lobbyOut, ...nextPath]);
      setDestination(stage.targetPos);
      setTargetFacingAngle(stage.facingAngle);
      setIsGuiding(true);
      return;
    }

    // Final destination reached!
    pendingStageRef.current = null;
    setIsGuiding(false);
    setHasArrived(true);

    if (stage?.type === 'exit_desk') {
      setCheckoutModalOpen(true);
      return;
    }
    if (stage?.type === 'return_desk') {
      setReturnModalOpen(true);
      return;
    }

    if (guideType === 'seat' && previewSeat) {
      setIsSeated(true);
      await markSeated(previewSeat.seatCode);
      setArrivalBanner({
        title: 'YOU HAVE REACHED YOUR SEAT!',
        subtitle: `Your assigned seat: ${previewSeat.seatCode} • Floor ${previewSeat.floorNumber} (${previewSeat.zoneName})`,
      });
    } else if (guideType === 'book' && targetBook) {
      setArrivalBanner({
        title: 'BOOK FOUND AT SHELF!',
        subtitle: `${targetBook.title} • Floor ${targetBook.floorNumber} • Shelf ${targetBook.shelfId} • ${targetBook.rackId} • Level ${targetBook.level}`,
      });
    }
  }, [
    guideType,
    markSeated,
    moveElevator,
    navGridFloor1,
    navGridFloor2,
    previewSeat,
    showToast,
    state.elevatorState.currentFloor,
    targetBook,
  ]);

  // Consume pending Book Guide or Seat Resume from Landing / Student Portal
  useEffect(() => {
    if (!pendingGuideBookId) return;
    const book = state.books.find((b) => b.bookId === pendingGuideBookId);
    if (book) {
      const t = setTimeout(() => {
        startGuideToBook(book);
        clearPendingGuideBook();
      }, 350);
      return () => clearTimeout(t);
    }
    clearPendingGuideBook();
  }, [pendingGuideBookId, state.books, startGuideToBook, clearPendingGuideBook]);

  useEffect(() => {
    if (!pendingGuideSeatCode) return;
    const seat = state.seats.find((s) => s.seatCode === pendingGuideSeatCode);
    if (seat) {
      const t = setTimeout(() => {
        setPreviewSeat(seat);
        setTeleportTarget(seat.position);
        setTargetFacingAngle(seat.facingYaw);
        setIsSeated(true);
        setArrivalBanner({
          title: 'SESSION RESUMED AT YOUR SEAT',
          subtitle: `Assigned seat: ${seat.seatCode} • Floor ${seat.floorNumber}`,
        });
        clearPendingGuideSeat();
      }, 350);
      return () => clearTimeout(t);
    }
    clearPendingGuideSeat();
  }, [pendingGuideSeatCode, state.seats, clearPendingGuideSeat]);

  const handlePositionUpdate = useCallback(
    (pos: Vector3Data, yaw: number, anim: CharacterAnimState) => {
      setCharPos({ ...pos });
      setCharYaw(yaw);
      if (session?.dbStudentId && activeVisit) {
        broadcastMyActorState({
          studentDbId: session.dbStudentId,
          studentCode: session.studentId || 'STU',
          displayName: session.name.split(' ')[0] || 'Student',
          avatarColor: '#06b6d4',
          floorNumber: getFloorFromY(pos.y),
          position: pos,
          yaw,
          seatId: assignedSeat?.id ?? activeVisit.seatId ?? null,
          seatCode: assignedSeat?.seatCode ?? activeVisit.seatCode ?? null,
          carriedCount: heldBooks.length,
          animState: anim,
        });
      }
    },
    [activeVisit, assignedSeat, broadcastMyActorState, heldBooks.length, session]
  );

  const handleManualOverride = useCallback(() => {
    pendingStageRef.current = null;
    setIsGuiding(false);
    if (isSeated) {
      setIsSeated(false);
      void markStandUp();
    }
  }, [isSeated, markStandUp]);

  const handleSitOnAssignedSeat = useCallback(() => {
    if (!activeVisit || !assignedSeat) return;
    setPreviewSeat(assignedSeat);
    startGuideToSeat(assignedSeat);
  }, [activeVisit, assignedSeat, startGuideToSeat]);

  const handleStandUpFromSeat = useCallback(async () => {
    if (!assignedSeat) {
      setIsSeated(false);
      return;
    }
    setIsSeated(false);
    setHasArrived(false);
    setArrivalBanner(null);
    // Step character just clear of chair into the walkway while keeping seat booking intact
    const standPos: Vector3Data = {
      x: assignedSeat.position.x - Math.sin(assignedSeat.facingYaw) * 0.45,
      y: assignedSeat.position.y,
      z: assignedSeat.position.z - Math.cos(assignedSeat.facingYaw) * 0.45,
    };
    setTeleportTarget(standPos);
    await markStandUp();
    showToast(`Stood up from ${assignedSeat.seatCode}. Your seat stays reserved.`);
  }, [assignedSeat, markStandUp, showToast]);

  const handleResetCameraAndSpawn = useCallback(() => {
    pendingStageRef.current = null;
    setIsGuiding(false);
    setHasArrived(false);
    setIsSeated(false);
    setWaypoints([]);
    setDestination(null);
    setTargetBook(null);
    setArrivalBanner(null);
    setCameraMode('third-person');
    setResetSignal((n) => n + 1);
  }, []);

  const handleRecenterCamera = useCallback(() => {
    setCameraMode('third-person');
    setRecenterSignal((n) => n + 1);
    setRecenterPulse(true);
    setTimeout(() => setRecenterPulse(false), 650);
  }, []);

  const handleLibraryOverviewCamera = useCallback(() => {
    setCameraMode('orbit');
    setOverviewSignal((n) => n + 1);
    showToast('Switched to Library Overview camera.');
  }, [showToast]);

  const toggleFullscreen = useCallback(() => {
    if (!document.fullscreenElement && containerRef.current) {
      void containerRef.current.requestFullscreen();
      setIsFullscreen(true);
    } else if (document.fullscreenElement) {
      void document.exitFullscreen();
      setIsFullscreen(false);
    }
  }, []);

  const handleSelectBook = useCallback(
    (book: Book) => {
      setSelectedBook(book);
      const shelf =
        state.layout.bookshelves.find((s) => s.shelfId === book.shelfId) ??
        null;
      setSelectedShelf(shelf);
      setRightOpen(true);
      recordBookView(book.bookId);
    },
    [recordBookView, state.layout.bookshelves]
  );

  const handleSelectShelf = useCallback((shelf: BookshelfData) => {
    setSelectedShelf(shelf);
    setSelectedBook(null);
    setRightOpen(true);
  }, []);

  const shelfBooks = useMemo(() => {
    if (!selectedShelf) return [];
    return state.books.filter((b) => b.shelfId === selectedShelf.shelfId);
  }, [selectedShelf, state.books]);

  const loadingText =
    loadingStep === 0
      ? 'INITIALIZING LIBRAVERSE...'
      : loadingStep === 1
        ? 'LOADING LIBRARY ENVIRONMENT...'
        : 'WELCOME TO LIBRAVERSE';

  return (
    <div
      ref={containerRef}
      className="relative h-[100dvh] w-full overflow-hidden bg-[#050a16] text-slate-100 select-none touch-none"
    >
      {/* 3D Canvas Viewport */}
      {webglOk ? (
        <Canvas
          shadows
          dpr={[1, 1.75]}
          camera={{ position: [0, 3.8, 20.5], fov: 52, near: 0.1, far: 140 }}
          onCreated={() => setSceneReady(true)}
          className="h-full w-full"
        >
          <color attach="background" args={['#070e1d']} />
          <fog attach="fog" args={['#070e1d', 30, 68]} />

          <ambientLight intensity={0.48} color="#cbd5e1" />
          <hemisphereLight args={['#bae6fd', '#0f172a', 0.55]} position={[0, 12, 0]} />
          <directionalLight
            position={[15, 22, 14]}
            intensity={1.35}
            color="#fff7ed"
            castShadow
            shadow-mapSize={[2048, 2048]}
            shadow-camera-left={-25}
            shadow-camera-right={25}
            shadow-camera-top={20}
            shadow-camera-bottom={-20}
            shadow-bias={-0.0005}
          />
          <pointLight position={[0, 4.5, 11]} intensity={1.0} distance={22} color="#38bdf8" />
          <pointLight position={[0, 9.8, -6]} intensity={1.1} distance={26} color="#bae6fd" />
          <pointLight position={[-12, 9.8, 4]} intensity={0.9} distance={22} color="#e0f2fe" />
          <pointLight position={[12, 9.8, 4]} intensity={0.9} distance={22} color="#e0f2fe" />

          <Suspense fallback={null}>
            <LibraryBuilding
              zones={state.layout.zones}
              showZoneLabels={showZoneLabels}
            />

            <ElevatorAndStairs
              elevatorState={state.elevatorState}
              characterPos={charPos}
              onInteractElevator={() => setElevatorModalOpen(true)}
            />

            <LibraryFurniture
              furniture={state.layout.furniture}
              seats={state.seats}
              selectedSeatCode={previewSeat?.seatCode ?? null}
              mySeatCode={assignedSeat?.seatCode ?? activeVisit?.seatCode ?? null}
              characterPos={charPos}
              isCheckedIn={Boolean(activeVisit)}
              onClickCheckInDesk={() => setCheckInOpen(true)}
              onClickCheckOutDesk={() => setCheckoutModalOpen(true)}
              onClickReturnDesk={() => setReturnModalOpen(true)}
              onSelectSeat3D={(seat) => {
                setPreviewSeat(seat);
                setSeatModalOpen(true);
              }}
              onInteractFurniture={(item) =>
                showToast(
                  `${item.label} • Floor ${item.floorNumber}`
                )
              }
            />

            {state.layout.bookshelves.map((shelf) => (
              <BookshelfUnit
                key={shelf.shelfId}
                shelf={shelf}
                books={state.books.filter((b) => b.shelfId === shelf.shelfId)}
                selectedShelfId={selectedShelf?.shelfId ?? null}
                targetBookId={targetBook?.bookId ?? null}
                heldBookIds={heldBooks.map((h) => h.bookId)}
                showArrivalLabel={hasArrived && guideType === 'book'}
                onSelectShelf={handleSelectShelf}
                onSelectBook={handleSelectBook}
              />
            ))}

            <NavigationPath3D
              waypoints={waypoints}
              destination={destination}
              targetBookPos={targetBook ? targetBook.worldPosition : null}
            />

            <OtherStudentsLayer
              actors={state.liveActors}
              selfStudentDbId={session?.dbStudentId}
            />

            <LibrarianCharacter
              navGridFloor1={navGridFloor1}
              navGridFloor2={navGridFloor2}
              cameraMode={cameraMode}
              waypoints={waypoints}
              isGuiding={isGuiding}
              guideType={guideType}
              targetFacingAngle={targetFacingAngle}
              targetBookWorldPos={targetBook ? targetBook.worldPosition : null}
              hasArrived={hasArrived}
              isSeated={isSeated}
              carriedBooks={heldBooks}
              actionAnim={actionAnim}
              studentDisplayName={
                activeVisit ? session?.name.split(' ')[0] : undefined
              }
              elevatorState={state.elevatorState}
              resetSignal={resetSignal}
              recenterSignal={recenterSignal}
              overviewSignal={overviewSignal}
              zoomDeltaSignal={zoomDeltaSignal}
              teleportTarget={teleportTarget}
              onTeleportConsumed={() => setTeleportTarget(null)}
              onPositionUpdate={handlePositionUpdate}
              onArriveAtDestination={() => void handleArriveAtDestination()}
              onManualOverride={handleManualOverride}
            />
          </Suspense>
        </Canvas>
      ) : (
        <div className="flex h-full w-full items-center justify-center bg-slate-950 p-8 text-center">
          <div className="glass-panel-strong max-w-md rounded-2xl p-6">
            <h2 className="font-display text-xl font-bold text-cyan-300">
              2D Fallback Mode (WebGL Unavailable)
            </h2>
            <p className="mt-2 text-sm text-slate-300">
              Use the Check-In button, Seat Map, and Find My Book panel above to
              check in, reserve seats, and view locations in 2D.
            </p>
          </div>
        </div>
      )}

      {/* Multi-Stage Cinematic Loading Overlay */}
      <AnimatePresence>
        {(!sceneReady || showWelcomeSplash) && webglOk && (
          <motion.div
            initial={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.45 }}
            className="fixed inset-0 z-50 flex flex-col items-center justify-center bg-[#050a16]"
          >
            <div className="h-14 w-14 animate-spin rounded-full border-2 border-cyan-500/20 border-t-cyan-400" />
            <p className="mt-5 font-display text-xl font-bold tracking-widest text-white">
              {loadingText}
            </p>
            <p className="mt-1.5 font-mono text-xs text-cyan-400">
              Two-Floor Digital Twin • MySQL 84-Seat Engine • Socket.IO Live
            </p>
          </motion.div>
        )}
      </AnimatePresence>

      {/* TOP NAVIGATION BAR */}
      <header className="pointer-events-none fixed left-2 right-2 top-2 z-30 flex items-center justify-between gap-2 sm:left-3 sm:right-3 sm:top-3">
        <div className="pointer-events-auto glass-panel flex min-w-0 items-center gap-2 rounded-2xl px-2.5 py-1.5 sm:gap-2.5 sm:px-3.5 sm:py-2">
          <button
            onClick={() => setActiveView('landing')}
            className="flex min-h-[36px] items-center gap-2 text-left transition hover:opacity-90"
          >
            <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-gradient-to-br from-cyan-400 to-blue-600">
              <Boxes className="h-4 w-4 text-white" />
            </div>
            <div className="min-w-0">
              <p className="font-display text-xs font-bold leading-none text-white sm:text-sm">
                LIBRAVERSE
              </p>
              <p className="truncate text-[10px] text-cyan-400">
                F{currentFloor} • {state.liveActors.length} Inside
              </p>
            </div>
          </button>

          <div className="hidden h-5 w-px bg-white/10 lg:block" />

          <div className="hidden items-center gap-1 lg:flex">
            <button
              onClick={() => setActiveView('landing')}
              className="inline-flex items-center gap-1 rounded-lg px-2 py-1.5 text-xs text-slate-300 hover:bg-white/10 hover:text-white"
            >
              <Home className="h-3.5 w-3.5" />
              Home
            </button>
            <button
              onClick={() => setCheckInOpen(true)}
              className={`inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-xs font-semibold transition ${
                activeVisit
                  ? 'bg-emerald-500/20 text-emerald-300'
                  : 'bg-cyan-500/20 text-cyan-200 hover:bg-cyan-500/30'
              }`}
            >
              <KeyRound className="h-3.5 w-3.5" />
              {activeVisit
                ? `Checked In${activeVisit.seatCode ? ` (${activeVisit.seatCode})` : ''}`
                : 'Check-In Desk'}
            </button>
            <button
              onClick={() => setSeatModalOpen(true)}
              className="inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-xs font-medium text-slate-200 hover:bg-white/10"
            >
              <Armchair className="h-3.5 w-3.5 text-cyan-400" />
              Seat Map
            </button>
            <button
              onClick={() => setElevatorModalOpen(true)}
              className="inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-xs font-medium text-slate-200 hover:bg-white/10"
            >
              <ArrowUpDown className="h-3.5 w-3.5 text-indigo-300" />
              Elevator
            </button>
            <button
              onClick={() => setReturnModalOpen(true)}
              className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-500/15 px-2.5 py-1.5 text-xs font-semibold text-emerald-200 hover:bg-emerald-500/25"
            >
              <RotateCcw className="h-3.5 w-3.5" />
              Return Books
            </button>
            {activeVisit && (
              <button
                onClick={() =>
                  heldBooks.length > 0
                    ? navigateToTarget({
                        type: 'exit_desk',
                        targetFloor: 1,
                        targetPos: { x: 3.6, y: 0, z: 14.9 },
                        facingAngle: Math.PI,
                      })
                    : setCheckoutModalOpen(true)
                }
                className="inline-flex items-center gap-1.5 rounded-lg bg-amber-500/15 px-2.5 py-1.5 text-xs font-semibold text-amber-200 hover:bg-amber-500/25"
              >
                <LogOut className="h-3.5 w-3.5" />
                {heldBooks.length > 0
                  ? `Exit / Borrow (${heldBooks.length})`
                  : 'Check Out'}
              </button>
            )}
          </div>
        </div>

        <div className="pointer-events-auto flex items-center gap-1.5 sm:gap-2">
          <button
            onClick={() => setMobileMenuOpen((v) => !v)}
            title="Library Quick Actions"
            aria-label="Library Quick Actions"
            className={`glass-panel inline-flex min-h-[40px] min-w-[40px] items-center justify-center gap-1 rounded-xl px-2.5 text-xs font-semibold transition lg:hidden ${
              mobileMenuOpen ? 'border-cyan-400 text-cyan-300' : 'text-slate-200'
            }`}
          >
            <Menu className="h-4 w-4" />
            <span className="hidden sm:inline">Actions</span>
          </button>

          <button
            onClick={toggleAmbientAudio}
            title={ambientPlaying ? 'Mute ambient audio' : 'Play subtle ambient audio'}
            className="glass-panel hidden min-h-[40px] min-w-[40px] items-center justify-center rounded-xl p-2 text-slate-200 transition hover:text-cyan-300 sm:inline-flex"
          >
            {ambientPlaying ? (
              <Volume2 className="h-4 w-4 text-cyan-300" />
            ) : (
              <VolumeX className="h-4 w-4" />
            )}
          </button>
          <button
            onClick={toggleLeftPanel}
            title="Toggle Zones & Radar"
            aria-label="Toggle Zones & Radar"
            className={`glass-panel flex min-h-[40px] min-w-[40px] items-center justify-center rounded-xl p-2 transition hover:text-cyan-300 ${
              leftOpen ? 'border-cyan-400/50 text-cyan-300' : 'text-slate-200'
            }`}
          >
            {leftOpen ? (
              <PanelLeftClose className="h-4 w-4" />
            ) : (
              <PanelLeftOpen className="h-4 w-4" />
            )}
          </button>
          <button
            onClick={toggleRightPanel}
            title="Toggle Find My Book"
            aria-label="Toggle Find My Book"
            className={`glass-panel flex min-h-[40px] min-w-[40px] items-center justify-center rounded-xl p-2 transition hover:text-cyan-300 ${
              rightOpen ? 'border-cyan-400/50 text-cyan-300' : 'text-slate-200'
            }`}
          >
            {rightOpen ? (
              <PanelRightClose className="h-4 w-4" />
            ) : (
              <PanelRightOpen className="h-4 w-4" />
            )}
          </button>
          <button
            onClick={() =>
              session
                ? setActiveView(session.role === 'admin' ? 'admin' : 'student')
                : openAuthModal('student')
            }
            className="glass-panel inline-flex min-h-[40px] items-center gap-1.5 rounded-xl px-2.5 py-1.5 text-xs font-semibold text-white transition hover:border-cyan-400/50 sm:px-3.5"
          >
            <User className="h-3.5 w-3.5 text-cyan-400" />
            <span className="hidden sm:inline">
              {session ? session.name : 'Portal'}
            </span>
          </button>
        </div>
      </header>

      {/* Collapsible Mobile & Landscape Actions Drawer */}
      <AnimatePresence>
        {mobileMenuOpen && (
          <motion.div
            initial={{ opacity: 0, y: -8 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -8 }}
            className="glass-panel-strong fixed left-2 right-2 top-14 z-40 grid max-h-[calc(100dvh-5rem)] grid-cols-2 gap-2 overflow-y-auto rounded-2xl p-3 sm:left-auto sm:right-3 sm:w-80 lg:hidden"
          >
            <button
              onClick={() => {
                setMobileMenuOpen(false);
                setCheckInOpen(true);
              }}
              className="flex min-h-[44px] items-center justify-center gap-1.5 rounded-xl bg-cyan-500/20 px-3 py-2 text-xs font-semibold text-cyan-200"
            >
              <KeyRound className="h-3.5 w-3.5" />
              {activeVisit ? `Checked In (${activeVisit.seatCode || 'Desk'})` : 'Check-In Desk'}
            </button>
            <button
              onClick={() => {
                setMobileMenuOpen(false);
                setSeatModalOpen(true);
              }}
              className="flex min-h-[44px] items-center justify-center gap-1.5 rounded-xl bg-indigo-500/20 px-3 py-2 text-xs font-semibold text-indigo-200"
            >
              <Armchair className="h-3.5 w-3.5" />
              Seat Map
            </button>
            <button
              onClick={() => {
                setMobileMenuOpen(false);
                setElevatorModalOpen(true);
              }}
              className="flex min-h-[44px] items-center justify-center gap-1.5 rounded-xl bg-white/10 px-3 py-2 text-xs font-semibold text-white"
            >
              <ArrowUpDown className="h-3.5 w-3.5 text-cyan-300" />
              Elevator
            </button>
            <button
              onClick={() => {
                setMobileMenuOpen(false);
                setReturnModalOpen(true);
              }}
              className="flex min-h-[44px] items-center justify-center gap-1.5 rounded-xl bg-emerald-500/20 px-3 py-2 text-xs font-semibold text-emerald-200"
            >
              <RotateCcw className="h-3.5 w-3.5" />
              Return Books
            </button>
            {activeVisit && (
              <button
                onClick={() => {
                  setMobileMenuOpen(false);
                  if (heldBooks.length > 0) {
                    navigateToTarget({
                      type: 'exit_desk',
                      targetFloor: 1,
                      targetPos: { x: 3.6, y: 0, z: 14.9 },
                      facingAngle: Math.PI,
                    });
                  } else {
                    setCheckoutModalOpen(true);
                  }
                }}
                className="col-span-2 flex min-h-[44px] items-center justify-center gap-1.5 rounded-xl bg-amber-500/20 px-3 py-2 text-xs font-bold text-amber-200"
              >
                <LogOut className="h-3.5 w-3.5" />
                {heldBooks.length > 0
                  ? `Go to Exit / Borrow (${heldBooks.length})`
                  : 'Check Out'}
              </button>
            )}
            <button
              onClick={() => {
                setMobileMenuOpen(false);
                setActiveView('landing');
              }}
              className="flex min-h-[44px] items-center justify-center gap-1.5 rounded-xl border border-white/10 bg-white/5 px-3 py-2 text-xs text-slate-300"
            >
              <Home className="h-3.5 w-3.5" />
              Home
            </button>
            <button
              onClick={() => {
                toggleAmbientAudio();
                setMobileMenuOpen(false);
              }}
              className="flex min-h-[44px] items-center justify-center gap-1.5 rounded-xl border border-white/10 bg-white/5 px-3 py-2 text-xs text-slate-300"
            >
              {ambientPlaying ? <Volume2 className="h-3.5 w-3.5 text-cyan-300" /> : <VolumeX className="h-3.5 w-3.5" />}
              {ambientPlaying ? 'Mute Sound' : 'Ambient Audio'}
            </button>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Arrival Success Banner */}
      <AnimatePresence>
        {arrivalBanner && (
          <motion.div
            initial={{ opacity: 0, y: -16 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -16 }}
            className="pointer-events-auto fixed left-1/2 top-20 z-30 flex -translate-x-1/2 items-center gap-3 rounded-2xl border border-emerald-400/50 bg-slate-950/90 px-4 py-2.5 shadow-[0_0_30px_rgba(16,185,129,0.35)] backdrop-blur-xl"
          >
            <CheckCircle2 className="h-5 w-5 shrink-0 text-emerald-400" />
            <div className="text-xs">
              <p className="font-semibold text-emerald-300">
                {arrivalBanner.title}
              </p>
              <p className="text-slate-300">{arrivalBanner.subtitle}</p>
            </div>
            <button
              onClick={() => setArrivalBanner(null)}
              className="rounded-lg p-1 text-slate-400 hover:bg-white/10 hover:text-white"
            >
              <X className="h-4 w-4" />
            </button>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Persistent BOOKS CARRIED Counter HUD */}
      {(heldBooks.length > 0 || Boolean(activeVisit)) && (
        <button
          onClick={() =>
            heldBooks.length > 0
              ? navigateToTarget({
                  type: 'exit_desk',
                  targetFloor: 1,
                  targetPos: { x: 3.6, y: 0, z: 14.9 },
                  facingAngle: Math.PI,
                })
              : toggleRightPanel()
          }
          className={`fixed top-14 z-20 inline-flex items-center gap-1.5 rounded-xl border px-2.5 py-1.5 font-mono text-[10px] font-bold shadow-lg backdrop-blur-md transition sm:top-20 sm:px-3 sm:text-[11px] ${
            rightOpen ? 'right-3 lg:right-[21rem]' : 'right-3'
          } ${
            heldBooks.length > 0
              ? 'border-cyan-400/60 bg-slate-950/90 text-cyan-200 shadow-[0_0_20px_rgba(34,211,238,0.28)] hover:bg-cyan-500/20'
              : 'border-white/15 bg-slate-950/75 text-slate-300 hover:bg-white/10'
          }`}
        >
          <BookOpen className="h-3.5 w-3.5 text-cyan-400" />
          CARRIED: {heldBooks.length}
        </button>
      )}

      {/* Floating [SIT] / [STAND UP] Interaction Control */}
      <AnimatePresence>
        {activeVisit &&
          assignedSeat &&
          !isGuiding &&
          (isSeated ||
            (getFloorFromY(charPos.y) === assignedSeat.floorNumber &&
              Math.hypot(
                charPos.x - assignedSeat.position.x,
                charPos.z - assignedSeat.position.z
              ) < 2.2)) && (
            <motion.div
              initial={{ opacity: 0, y: 12 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: 12 }}
              className="fixed bottom-20 left-1/2 z-30 -translate-x-1/2"
            >
              {!isSeated ? (
                <button
                  onClick={handleSitOnAssignedSeat}
                  className="inline-flex items-center gap-2 rounded-2xl border border-cyan-300 bg-slate-950/95 px-5 py-2.5 font-display text-xs font-bold tracking-wider text-cyan-200 shadow-[0_0_28px_rgba(34,211,238,0.5)] transition hover:bg-cyan-500 hover:text-slate-950"
                >
                  <Armchair className="h-4 w-4" />
                  [SIT] • SEAT {assignedSeat.seatCode}
                </button>
              ) : (
                <button
                  onClick={() => void handleStandUpFromSeat()}
                  className="inline-flex items-center gap-2 rounded-2xl border border-amber-300 bg-slate-950/95 px-5 py-2.5 font-display text-xs font-bold tracking-wider text-amber-200 shadow-[0_0_28px_rgba(245,158,11,0.45)] transition hover:bg-amber-400 hover:text-slate-950"
                >
                  <Armchair className="h-4 w-4" />
                  [STAND UP] • SEAT {assignedSeat.seatCode}
                </button>
              )}
            </motion.div>
          )}
      </AnimatePresence>

      {/* Toast */}
      <AnimatePresence>
        {toastMsg && (
          <motion.div
            initial={{ opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0 }}
            className="glass-panel-strong fixed bottom-24 left-1/2 z-30 -translate-x-1/2 rounded-xl px-4 py-2 text-xs font-medium text-cyan-200"
          >
            {toastMsg}
          </motion.div>
        )}
      </AnimatePresence>

      {/* LEFT PANEL: Floors, Zones, Filters & Live Radar */}
      <AnimatePresence>
        {leftOpen && (
          <motion.aside
            initial={{ x: -24, opacity: 0 }}
            animate={{ x: 0, opacity: 1 }}
            exit={{ x: -24, opacity: 0 }}
            className="fixed bottom-16 left-2 top-14 z-20 flex w-[min(272px,82vw)] flex-col gap-2.5 overflow-y-auto pr-1 sm:bottom-24 sm:left-3 sm:top-20 sm:w-64 sm:gap-3"
          >
            {/* Quick Actions for Mobile / All Screens */}
            <div className="glass-panel grid grid-cols-2 gap-1.5 rounded-2xl p-2.5 text-xs">
              <button
                onClick={() => setCheckInOpen(true)}
                className="flex items-center justify-center gap-1.5 rounded-xl bg-cyan-500/20 py-2 font-semibold text-cyan-200 hover:bg-cyan-500/30"
              >
                <KeyRound className="h-3.5 w-3.5" />
                Check In
              </button>
              <button
                onClick={() => setSeatModalOpen(true)}
                className="flex items-center justify-center gap-1.5 rounded-xl bg-indigo-500/20 py-2 font-semibold text-indigo-200 hover:bg-indigo-500/30"
              >
                <Armchair className="h-3.5 w-3.5" />
                Seats
              </button>
              <button
                onClick={() => setReturnModalOpen(true)}
                className="flex items-center justify-center gap-1.5 rounded-xl bg-emerald-500/15 py-2 font-semibold text-emerald-200 hover:bg-emerald-500/25"
              >
                <RotateCcw className="h-3.5 w-3.5" />
                Return
              </button>
              <button
                onClick={() => setCheckoutModalOpen(true)}
                className="flex items-center justify-center gap-1.5 rounded-xl bg-amber-500/15 py-2 font-semibold text-amber-200 hover:bg-amber-500/25"
              >
                <LogOut className="h-3.5 w-3.5" />
                Exit Desk
              </button>
            </div>

            <div className="glass-panel rounded-2xl p-3.5">
              <div className="mb-2.5 flex items-center justify-between">
                <span className="flex items-center gap-1.5 font-display text-xs font-bold uppercase tracking-wider text-cyan-300">
                  <MapPin className="h-3.5 w-3.5" />
                  Zones (Floor {currentFloor})
                </span>
                <button
                  onClick={() => setShowZoneLabels((v) => !v)}
                  className={`rounded-md px-2 py-0.5 text-[10px] font-medium transition ${
                    showZoneLabels
                      ? 'bg-cyan-500/20 text-cyan-300'
                      : 'bg-white/5 text-slate-400'
                  }`}
                >
                  Signs {showZoneLabels ? 'ON' : 'OFF'}
                </button>
              </div>
              <div className="space-y-1.5">
                {state.layout.zones.map((zone) => {
                  const isCurrent = currentZone?.zoneId === zone.zoneId;
                  return (
                    <button
                      key={zone.zoneId}
                      onClick={() =>
                        navigateToTarget({
                          type: 'zone',
                          targetFloor: zone.floorNumber,
                          targetPos: zone.center,
                          facingAngle: null,
                        })
                      }
                      className={`flex w-full items-center justify-between rounded-xl px-2.5 py-1.5 text-left text-[11px] transition ${
                        isCurrent
                          ? 'bg-cyan-500/20 text-white ring-1 ring-cyan-400/50'
                          : 'bg-white/5 text-slate-300 hover:bg-white/10'
                      }`}
                    >
                      <span className="flex items-center gap-2 truncate">
                        <span
                          className="h-2 w-2 shrink-0 rounded-full"
                          style={{ backgroundColor: zone.color }}
                        />
                        <span className="truncate">{zone.name}</span>
                      </span>
                      <span className="ml-1 shrink-0 font-mono text-[9px] text-slate-400">
                        {zone.shortCode}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="glass-panel rounded-2xl p-3.5">
              <div className="mb-2 flex items-center justify-between">
                <span className="flex items-center gap-1.5 font-display text-xs font-bold uppercase tracking-wider text-indigo-300">
                  <Filter className="h-3.5 w-3.5" />
                  Book Filters
                </span>
                <div className="flex gap-1 text-[10px]">
                  {(['all', 1, 2] as const).map((fl) => (
                    <button
                      key={String(fl)}
                      onClick={() => setFloorFilter(fl)}
                      className={`rounded px-1.5 py-0.5 font-mono ${
                        floorFilter === fl
                          ? 'bg-cyan-500 text-slate-950 font-bold'
                          : 'bg-white/5 text-slate-400'
                      }`}
                    >
                      {fl === 'all' ? 'All' : `F${fl}`}
                    </button>
                  ))}
                </div>
              </div>
              <div className="flex flex-wrap gap-1.5">
                <button
                  onClick={() => setSelectedCategory('All')}
                  className={`rounded-lg px-2 py-1 text-[10px] font-medium ${
                    selectedCategory === 'All'
                      ? 'bg-cyan-500 text-slate-950'
                      : 'bg-white/5 text-slate-300'
                  }`}
                >
                  All
                </button>
                {state.categories.map((cat) => (
                  <button
                    key={cat.categoryId}
                    onClick={() => {
                      setSelectedCategory(cat.name);
                      setRightOpen(true);
                    }}
                    className={`rounded-lg px-2 py-1 text-[10px] font-medium ${
                      selectedCategory === cat.name
                        ? 'bg-cyan-500 text-slate-950'
                        : 'bg-white/5 text-slate-300'
                    }`}
                  >
                    {cat.name}
                  </button>
                ))}
              </div>
            </div>

            <div className="block">
              <MiniMap2D
                layout={state.layout}
                seats={state.seats}
                liveActors={state.liveActors}
                characterPos={charPos}
                characterYaw={charYaw}
                waypoints={waypoints}
                destination={destination}
                highlightedShelfId={
                  targetBook?.shelfId ?? selectedShelf?.shelfId ?? null
                }
                selectedSeatCode={
                  previewSeat?.seatCode ?? assignedSeat?.seatCode ?? null
                }
              />
            </div>
          </motion.aside>
        )}
      </AnimatePresence>

      {/* RIGHT PANEL: FIND MY BOOK ACROSS FLOOR 1 & FLOOR 2 */}
      <AnimatePresence>
        {rightOpen && (
          <motion.aside
            initial={{ x: 24, opacity: 0 }}
            animate={{ x: 0, opacity: 1 }}
            exit={{ x: 24, opacity: 0 }}
            className="glass-panel-strong fixed bottom-16 right-2 top-14 z-20 flex w-[min(320px,86vw)] flex-col overflow-hidden rounded-2xl sm:bottom-24 sm:right-3 sm:top-20 sm:w-80 lg:w-96"
          >
            <div className="border-b border-white/10 p-3 sm:p-4">
              <div className="flex items-center justify-between gap-2">
                <span className="flex items-center gap-2 font-display text-sm font-bold text-white">
                  <Sparkles className="h-4 w-4 text-cyan-400" />
                  FIND MY BOOK
                </span>
                <div className="flex items-center gap-2">
                  <span className="font-mono text-[10px] text-cyan-300">
                    {filteredBooks.length} MATCHES
                  </span>
                  <button
                    onClick={() => setRightOpen(false)}
                    aria-label="Close search panel"
                    className="rounded-lg p-1 text-slate-400 hover:bg-white/10 hover:text-white lg:hidden"
                  >
                    <X className="h-4 w-4" />
                  </button>
                </div>
              </div>

              <div className="relative mt-3">
                <Search className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-cyan-400" />
                <input
                  ref={searchInputRef}
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder='Try "Python Programming" or "Java"...'
                  className="w-full rounded-xl border border-cyan-400/25 bg-slate-950/75 py-2 pl-9 pr-8 text-xs text-white placeholder-slate-400 outline-none focus:border-cyan-400"
                />
                {searchQuery && (
                  <button
                    onClick={() => setSearchQuery('')}
                    className="absolute right-2.5 top-2.5 text-slate-400 hover:text-white"
                  >
                    <X className="h-3.5 w-3.5" />
                  </button>
                )}
              </div>
            </div>

            {selectedBook ? (
              <div className="flex-1 overflow-y-auto p-4">
                <button
                  onClick={() => setSelectedBook(null)}
                  className="mb-3 text-xs font-medium text-cyan-400 hover:text-cyan-300"
                >
                  ← Back to results
                </button>

                <div className="flex gap-3.5">
                  <BookCoverArtwork
                    book={selectedBook}
                    className="h-32 w-24 shrink-0"
                  />
                  <div className="min-w-0 flex-1">
                    <span className="inline-block rounded bg-cyan-500/15 px-2 py-0.5 font-mono text-[10px] font-semibold text-cyan-300">
                      FLOOR {selectedBook.floorNumber} • {selectedBook.bookId}
                    </span>
                    <h3 className="mt-1.5 font-display text-sm font-bold leading-snug text-white">
                      {selectedBook.title}
                    </h3>
                    <p className="mt-1 text-xs text-slate-300">
                      {selectedBook.author}
                    </p>
                    <p className="mt-1 font-mono text-[10px] text-slate-400">
                      ISBN: {selectedBook.isbn}
                    </p>
                    <p
                      className={`mt-1.5 text-xs font-semibold ${
                        selectedBook.availableCopies > 0
                          ? 'text-emerald-400'
                          : 'text-amber-400'
                      }`}
                    >
                      {selectedBook.availableCopies}/{selectedBook.totalCopies}{' '}
                      available
                    </p>
                  </div>
                </div>

                <div className="mt-4 rounded-xl border border-cyan-500/25 bg-slate-900/75 p-3">
                  <p className="mb-2 font-mono text-[10px] font-semibold uppercase tracking-wider text-cyan-300">
                    Two-Floor Physical Location
                  </p>
                  <div className="grid grid-cols-2 gap-2 text-xs">
                    <div className="rounded-lg bg-white/5 px-2.5 py-1.5">
                      <span className="text-[10px] text-slate-400">Floor</span>
                      <p className="font-mono font-bold text-indigo-300">
                        Floor {selectedBook.floorNumber}
                      </p>
                    </div>
                    <div className="rounded-lg bg-white/5 px-2.5 py-1.5">
                      <span className="text-[10px] text-slate-400">Shelf</span>
                      <p className="font-mono font-bold text-cyan-300">
                        {selectedBook.shelfId}
                      </p>
                    </div>
                    <div className="rounded-lg bg-white/5 px-2.5 py-1.5">
                      <span className="text-[10px] text-slate-400">Rack / Level</span>
                      <p className="font-mono font-semibold text-white">
                        {selectedBook.rackId} • L0{selectedBook.level}
                      </p>
                    </div>
                    <div className="rounded-lg bg-white/5 px-2.5 py-1.5">
                      <span className="text-[10px] text-slate-400">Slot / XYZ</span>
                      <p className="font-mono font-semibold text-white">
                        Pos {String(selectedBook.position).padStart(2, '0')}
                      </p>
                    </div>
                  </div>
                </div>

                <button
                  onClick={() => startGuideToBook(selectedBook)}
                  className="mt-4 flex w-full items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-cyan-500 to-blue-600 py-3 font-display text-xs font-bold tracking-wide text-white shadow-[0_0_24px_rgba(6,182,212,0.45)] transition hover:brightness-110"
                >
                  <Navigation className="h-4 w-4" />
                  GUIDE ME TO THIS BOOK
                  {selectedBook.floorNumber !== currentFloor
                    ? ` (VIA ELEVATOR TO F${selectedBook.floorNumber})`
                    : ''}
                </button>

                <div className="mt-2.5 grid grid-cols-2 gap-2">
                  <button
                    onClick={() => toggleFavoriteBook(selectedBook.bookId)}
                    className={`inline-flex items-center justify-center gap-1.5 rounded-xl border py-2 text-xs font-medium transition ${
                      currentStudent?.favoriteBookIds.includes(
                        selectedBook.bookId
                      )
                        ? 'border-rose-400/50 bg-rose-500/15 text-rose-200'
                        : 'border-white/10 bg-white/5 text-slate-300 hover:bg-white/10'
                    }`}
                  >
                    <Heart className="h-3.5 w-3.5" />
                    Favorite
                  </button>
                  <button
                    onClick={() => {
                      requestReservation(selectedBook.bookId);
                      showToast(`Reserved "${selectedBook.title}"!`);
                    }}
                    className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-white/10 bg-white/5 py-2 text-xs font-medium text-slate-200 hover:border-cyan-400/40"
                  >
                    <Layers className="h-3.5 w-3.5 text-cyan-400" />
                    Reserve
                  </button>
                </div>
              </div>
            ) : selectedShelf && !searchQuery ? (
              <div className="flex-1 overflow-y-auto p-4">
                <div className="mb-3 flex items-center justify-between">
                  <div>
                    <span className="font-mono text-[10px] font-semibold text-cyan-400">
                      FLOOR {selectedShelf.floorNumber} • {selectedShelf.shelfId}
                    </span>
                    <h3 className="font-display text-sm font-bold text-white">
                      {selectedShelf.label}
                    </h3>
                  </div>
                  <button
                    onClick={() => setSelectedShelf(null)}
                    className="rounded-lg bg-white/5 px-2.5 py-1 text-xs text-slate-300"
                  >
                    All Books
                  </button>
                </div>
                <div className="space-y-2.5">
                  {shelfBooks.map((book) => (
                    <div
                      key={book.bookId}
                      onClick={() => handleSelectBook(book)}
                      className="cursor-pointer rounded-xl border border-white/10 bg-white/5 p-3 hover:border-cyan-400/40"
                    >
                      <p className="text-xs font-semibold text-white">
                        {book.title}
                      </p>
                      <p className="mt-0.5 text-[11px] text-slate-400">
                        {book.author} • {book.rackId} • L{book.level}
                      </p>
                    </div>
                  ))}
                </div>
              </div>
            ) : (
              <div className="flex-1 space-y-2 overflow-y-auto p-3">
                {filteredBooks.map((book) => (
                  <div
                    key={book.bookId}
                    onClick={() => handleSelectBook(book)}
                    className="group cursor-pointer rounded-xl border border-white/10 bg-white/[0.04] p-2.5 transition hover:border-cyan-400/45 hover:bg-cyan-500/10"
                  >
                    <div className="flex gap-3">
                      <BookCoverArtwork
                        book={book}
                        compact
                        className="h-16 w-12 shrink-0"
                      />
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center justify-between gap-1">
                          <span className="font-mono text-[10px] font-semibold text-cyan-300">
                            F{book.floorNumber} • {book.shelfId} • {book.rackId}
                          </span>
                          <span className="text-[10px] font-semibold text-emerald-400">
                            {book.availableCopies}/{book.totalCopies}
                          </span>
                        </div>
                        <p className="mt-0.5 truncate text-xs font-semibold text-white">
                          {book.title}
                        </p>
                        <p className="truncate text-[11px] text-slate-400">
                          {book.author}
                        </p>
                        <div className="mt-1.5 flex items-center justify-between">
                          <span className="text-[10px] text-slate-400">
                            {book.department}
                          </span>
                          <button
                            onClick={(e) => {
                              e.stopPropagation();
                              startGuideToBook(book);
                            }}
                            className="inline-flex items-center gap-1 rounded-md bg-cyan-500/20 px-2 py-0.5 text-[10px] font-semibold text-cyan-200 hover:bg-cyan-500 hover:text-slate-950"
                          >
                            <Navigation className="h-2.5 w-2.5" />
                            Guide Me
                          </button>
                        </div>
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </motion.aside>
        )}
      </AnimatePresence>

      {/* Touch Virtual D-Pad for Mobile Portrait & Mobile Landscape */}
      {(viewport.isCompact || viewport.isTouch) && !leftOpen && (
        <div
          onPointerDown={(e) => e.stopPropagation()}
          className="fixed bottom-14 left-3 z-30 grid grid-cols-3 gap-1 sm:bottom-16"
        >
          <div />
          <button
            type="button"
            aria-label="Walk forward"
            onPointerDown={() => triggerVirtualKey('KeyW', true)}
            onPointerUp={() => triggerVirtualKey('KeyW', false)}
            onPointerLeave={() => triggerVirtualKey('KeyW', false)}
            onPointerCancel={() => triggerVirtualKey('KeyW', false)}
            className="glass-panel flex h-10 w-10 items-center justify-center rounded-xl text-cyan-200 active:scale-95 active:bg-cyan-500/30"
          >
            <ArrowUp className="h-4 w-4" />
          </button>
          <div />
          <button
            type="button"
            aria-label="Strafe left"
            onPointerDown={() => triggerVirtualKey('KeyA', true)}
            onPointerUp={() => triggerVirtualKey('KeyA', false)}
            onPointerLeave={() => triggerVirtualKey('KeyA', false)}
            onPointerCancel={() => triggerVirtualKey('KeyA', false)}
            className="glass-panel flex h-10 w-10 items-center justify-center rounded-xl text-cyan-200 active:scale-95 active:bg-cyan-500/30"
          >
            <ArrowLeft className="h-4 w-4" />
          </button>
          <button
            type="button"
            aria-label="Walk backward"
            onPointerDown={() => triggerVirtualKey('KeyS', true)}
            onPointerUp={() => triggerVirtualKey('KeyS', false)}
            onPointerLeave={() => triggerVirtualKey('KeyS', false)}
            onPointerCancel={() => triggerVirtualKey('KeyS', false)}
            className="glass-panel flex h-10 w-10 items-center justify-center rounded-xl text-cyan-200 active:scale-95 active:bg-cyan-500/30"
          >
            <ArrowDown className="h-4 w-4" />
          </button>
          <button
            type="button"
            aria-label="Strafe right"
            onPointerDown={() => triggerVirtualKey('KeyD', true)}
            onPointerUp={() => triggerVirtualKey('KeyD', false)}
            onPointerLeave={() => triggerVirtualKey('KeyD', false)}
            onPointerCancel={() => triggerVirtualKey('KeyD', false)}
            className="glass-panel flex h-10 w-10 items-center justify-center rounded-xl text-cyan-200 active:scale-95 active:bg-cyan-500/30"
          >
            <ArrowRight className="h-4 w-4" />
          </button>
        </div>
      )}

      {/* GOOGLE MAPS STYLE FLOATING CAMERA RECENTER, ZOOM & OVERVIEW CONTROLS (Right Side) */}
      <div
        className={`fixed bottom-14 z-30 flex flex-col items-end gap-1.5 transition-all duration-300 sm:bottom-20 sm:gap-2 ${
          rightOpen ? 'right-3 lg:right-[21.5rem]' : 'right-3 sm:right-4'
        }`}
      >
        {/* Recenter Camera Button (White circular Google Maps style) */}
        <div className="group relative flex items-center">
          <span className="pointer-events-none mr-2.5 hidden rounded-lg border border-slate-700/80 bg-slate-950/90 px-2.5 py-1 text-[11px] font-semibold text-white opacity-0 shadow-lg backdrop-blur-md transition-opacity group-hover:opacity-100 lg:inline-block">
            Recenter Camera
          </span>
          <motion.button
            type="button"
            onClick={handleRecenterCamera}
            whileHover={{ scale: 1.06 }}
            whileTap={{ scale: 0.88 }}
            title="Recenter Camera"
            aria-label="Recenter Camera"
            className="relative flex h-11 w-11 items-center justify-center rounded-full bg-white text-slate-800 shadow-[0_4px_18px_rgba(2,6,23,0.45)] ring-1 ring-slate-200/80 transition hover:bg-slate-50 hover:text-blue-600 focus:outline-none focus:ring-2 focus:ring-cyan-400"
          >
            {recenterPulse && (
              <span className="pointer-events-none absolute inset-0 animate-ping rounded-full bg-blue-400/35" />
            )}
            <LocateFixed className="h-5 w-5" strokeWidth={2.2} />
          </motion.button>
        </div>

        <div className="flex flex-col items-end gap-1.5">
          {!viewport.isShortLandscape && (
            <>
              <button
                type="button"
                onClick={() =>
                  setZoomDeltaSignal((prev) => ({
                    delta: -0.9,
                    id: (prev?.id ?? 0) + 1,
                  }))
                }
                title="Zoom In"
                aria-label="Zoom In"
                className="flex h-9 w-9 items-center justify-center rounded-full bg-white/95 text-slate-700 shadow-md ring-1 ring-slate-200/70 transition active:scale-90 hover:bg-white hover:text-cyan-600"
              >
                <ZoomIn className="h-4 w-4" />
              </button>
              <button
                type="button"
                onClick={() =>
                  setZoomDeltaSignal((prev) => ({
                    delta: 0.9,
                    id: (prev?.id ?? 0) + 1,
                  }))
                }
                title="Zoom Out"
                aria-label="Zoom Out"
                className="flex h-9 w-9 items-center justify-center rounded-full bg-white/95 text-slate-700 shadow-md ring-1 ring-slate-200/70 transition active:scale-90 hover:bg-white hover:text-cyan-600"
              >
                <ZoomOut className="h-4 w-4" />
              </button>
            </>
          )}

          {/* Library Overview Reset Button */}
          <div className="group relative flex items-center">
            <span className="pointer-events-none mr-2.5 hidden rounded-lg border border-slate-700/80 bg-slate-950/90 px-2.5 py-1 text-[11px] font-semibold text-white opacity-0 shadow-lg backdrop-blur-md transition-opacity group-hover:opacity-100 lg:inline-block">
              Library Overview
            </span>
            <motion.button
              type="button"
              onClick={handleLibraryOverviewCamera}
              whileHover={{ scale: 1.06 }}
              whileTap={{ scale: 0.88 }}
              title="Reset Library Overview"
              aria-label="Reset Library Overview"
              className="flex h-10 w-10 items-center justify-center rounded-full bg-white/95 text-slate-700 shadow-[0_4px_14px_rgba(2,6,23,0.4)] ring-1 ring-slate-200/70 transition hover:bg-white hover:text-cyan-600 focus:outline-none focus:ring-2 focus:ring-cyan-400"
            >
              <Building2 className="h-4 w-4" strokeWidth={2} />
            </motion.button>
          </div>
        </div>
      </div>

      {/* BOTTOM CONTROL BAR */}
      <footer className="pointer-events-none fixed bottom-1.5 left-2 right-2 z-20 flex items-center justify-between gap-2 sm:bottom-3 sm:left-3 sm:right-3">
        <div className="pointer-events-auto glass-panel flex min-w-0 items-center gap-2 rounded-2xl px-2.5 py-1.5 text-[11px] sm:gap-3 sm:px-3.5 sm:py-2">
          <div className="hidden items-center gap-1.5 text-slate-300 lg:flex">
            <kbd className="rounded bg-white/10 px-1.5 py-0.5 font-mono text-[10px] text-cyan-300">
              WASD / Arrows
            </kbd>
            <span>Move</span>
            <kbd className="ml-1 rounded bg-white/10 px-1.5 py-0.5 font-mono text-[10px] text-cyan-300">
              Shift
            </kbd>
            <span>Run</span>
            <kbd className="ml-1 rounded bg-white/10 px-1.5 py-0.5 font-mono text-[10px] text-cyan-300">
              Stairs / Elevator
            </kbd>
            <span>Floor 1 ↔ 2</span>
          </div>

          <div className="hidden h-4 w-px bg-white/10 lg:block" />

          <div className="flex min-w-0 items-center gap-1.5 sm:gap-2">
            <span className="shrink-0 rounded bg-cyan-500/20 px-1.5 py-0.5 font-mono text-[10px] font-bold text-cyan-300">
              F{currentFloor}
            </span>
            <span className="max-w-[140px] truncate font-medium text-white sm:max-w-[220px]">
              {currentZone?.name ?? 'Central Hall'}
            </span>
            <span className="hidden items-center gap-1 text-slate-400 sm:inline-flex">
              <Users className="h-3 w-3 text-emerald-400" />
              {state.liveActors.length}
            </span>
          </div>
        </div>

        <div className="pointer-events-auto glass-panel flex shrink-0 items-center gap-1 rounded-2xl p-1 sm:gap-1.5 sm:p-1.5">
          {(
            [
              { id: 'third-person', label: '3rd Person', icon: Video },
              { id: 'first-person', label: '1st Person', icon: Eye },
              { id: 'orbit', label: 'Free Orbit', icon: Compass },
            ] as const
          ).map((mode) => (
            <button
              key={mode.id}
              onClick={() => setCameraMode(mode.id)}
              title={mode.label}
              className={`inline-flex min-h-[36px] min-w-[36px] items-center justify-center gap-1.5 rounded-xl px-2 py-1 text-xs font-semibold transition sm:px-2.5 sm:py-1.5 ${
                cameraMode === mode.id
                  ? 'bg-cyan-500 text-slate-950'
                  : 'text-slate-300 hover:bg-white/10'
              }`}
            >
              <mode.icon className="h-3.5 w-3.5" />
              <span className="hidden lg:inline">{mode.label}</span>
            </button>
          ))}

          <div className="mx-0.5 h-5 w-px bg-white/10" />

          <button
            onClick={handleResetCameraAndSpawn}
            title="Reset to entrance"
            className="inline-flex min-h-[36px] min-w-[36px] items-center justify-center gap-1 rounded-xl px-2 py-1 text-xs font-medium text-slate-300 hover:bg-white/10 hover:text-white sm:px-2.5 sm:py-1.5"
          >
            <RotateCcw className="h-3.5 w-3.5" />
            <span className="hidden lg:inline">Reset</span>
          </button>

          <button
            onClick={toggleFullscreen}
            title="Fullscreen"
            className="flex min-h-[36px] min-w-[36px] items-center justify-center rounded-xl p-1.5 text-slate-300 hover:bg-white/10 hover:text-white"
          >
            {isFullscreen ? (
              <Minimize2 className="h-4 w-4" />
            ) : (
              <Maximize2 className="h-4 w-4" />
            )}
          </button>
        </div>
      </footer>

      {/* MODALS */}
      <CheckInModal
        open={checkInOpen}
        onClose={() => setCheckInOpen(false)}
        onProceedToSeatSelection={() => setSeatModalOpen(true)}
        onResumeActiveSeat={(code) => {
          const seat = state.seats.find((s) => s.seatCode === code);
          if (seat) startGuideToSeat(seat);
        }}
      />

      <SeatBookingModal
        open={seatModalOpen}
        initialSeat={previewSeat}
        characterPos={charPos}
        onClose={() => setSeatModalOpen(false)}
        onPreviewSeat={(s) => setPreviewSeat(s)}
        onSeatBookedNavigate={(seat) => {
          showToast(
            `Seat ${seat.seatCode} confirmed! Guiding ${session?.name ?? 'you'} to Floor ${seat.floorNumber}...`
          );
          startGuideToSeat(seat);
        }}
      />

      <ElevatorPanelModal
        open={elevatorModalOpen}
        elevatorState={state.elevatorState}
        currentCharacterFloor={currentFloor}
        onClose={() => setElevatorModalOpen(false)}
        onSelectFloor={handleUseElevatorToFloor}
      />

      {/* Floating BOOK FOUND / TAKE BOOK Interaction Panel */}
      <AnimatePresence>
        {hasArrived && guideType === 'book' && targetBook && !takePanelDismissed && (
          <TakeBookFloatingPanel
            book={targetBook}
            onClose={() => setTakePanelDismissed(true)}
            onBookTaken={() => {
              setActionAnim('picking_book');
              setTimeout(() => setActionAnim(null), 950);
              showToast(
                `Picked up "${targetBook.title}"! Take another book, return to your seat, or go to the Borrowing Desk.`
              );
            }}
            onTakeAnotherBook={() => {
              setTakePanelDismissed(true);
              setHasArrived(false);
              setGuideType(null);
              setTargetBook(null);
              setSelectedBook(null);
              setArrivalBanner(null);
              setRightOpen(true);
              setTimeout(() => searchInputRef.current?.focus(), 120);
              showToast(
                `Carrying ${heldBooks.length} book(s). Search for another book to add!`
              );
            }}
            onReturnToSeat={() => {
              if (!assignedSeat) return;
              setTakePanelDismissed(true);
              startGuideToSeat(assignedSeat);
            }}
            onGoToExitDesk={() => {
              setTakePanelDismissed(true);
              navigateToTarget({
                type: 'exit_desk',
                targetFloor: 1,
                targetPos: { x: 3.6, y: 0, z: 14.9 },
                facingAngle: Math.PI,
              });
            }}
          />
        )}
      </AnimatePresence>

      <CheckoutModal
        open={checkoutModalOpen}
        onClose={() => setCheckoutModalOpen(false)}
        onBorrowedHandoverAnim={() => {
          setActionAnim('handover_book');
          setTimeout(() => setActionAnim(null), 950);
        }}
        onCheckedOutSuccess={(reminders) => {
          setIsSeated(false);
          setPreviewSeat(null);
          handleResetCameraAndSpawn();
          showToast(
            reminders.length > 0
              ? `Checked out & seat released. Reminder: ${reminders.length} borrowed book(s) active.`
              : 'Checked out cleanly! Your seat has been released.'
          );
        }}
      />

      <ReturnBooksModal
        open={returnModalOpen}
        onClose={() => setReturnModalOpen(false)}
        onReturnedHandoverAnim={() => {
          setActionAnim('handover_book');
          setTimeout(() => setActionAnim(null), 950);
        }}
      />
    </div>
  );
};
