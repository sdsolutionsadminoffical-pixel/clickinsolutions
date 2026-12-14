import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ChangeEvent,
  type FormEvent,
} from 'react';
import {
  APIProvider,
  Map as GoogleMap,
  AdvancedMarker,
  Pin,
  InfoWindow,
  useMap,
  useMapsLibrary,
} from '@vis.gl/react-google-maps';
import {
  Camera,
  MapPin,
  Upload,
  Trash2,
  Search,
  CheckCircle2,
  X,
  RefreshCw,
  LocateFixed,
  ShieldCheck,
  Plus,
  Eye,
  EyeOff,
} from 'lucide-react';
import type {
  ClientAccount,
  PhotoCategory,
  StoreLocation,
  StorePhoto,
  StoreStatus,
} from '../types';

interface ClickPhotoStoresViewProps {
  clients: ClientAccount[];
  selectedClientId: string;
  onSelectClient: (id: string) => void;
  stores: StoreLocation[];
  photos: StorePhoto[];
  onCreateStore: (input: {
    clientId: string;
    placeId: string;
    name: string;
    formattedAddress: string;
    lat: number;
    lng: number;
    managerName: string;
    activeCampaign: string;
    status: StoreStatus;
  }) => Promise<void>;
  onDeleteStore: (storeId: string) => Promise<void>;
  onCreatePhoto: (input: {
    clientId: string;
    storeId: string;
    storeName: string;
    campaignName: string;
    caption: string;
    category: PhotoCategory;
    imageUrl: string;
    capturedVia: 'camera' | 'upload' | 'studio';
  }) => Promise<void>;
  onDeletePhoto: (photoId: string) => Promise<void>;
}

interface DiscoveredPlace {
  placeId: string;
  name: string;
  formattedAddress: string;
  lat: number;
  lng: number;
}

interface GmpLatLng {
  lat: () => number;
  lng: () => number;
}

interface GmpPlace {
  id?: string;
  displayName?: string;
  formattedAddress?: string;
  location?: GmpLatLng | null;
  viewport?: unknown;
  fetchFields: (opts: { fields: string[] }) => Promise<void>;
}

interface GmpSelectEvent extends Event {
  placePrediction: {
    toPlace: () => GmpPlace;
  };
}

const DEFAULT_CENTER = { lat: 20.5937, lng: 78.9629 };
const PHOTO_CATEGORIES: PhotoCategory[] = [
  'Storefront',
  'POS Display',
  'Signage',
  'Event',
  'Merchandising',
  'Dealer for Laptop',
  'Refurbished Mobile',
  'Second Hand Mobile',
  'Repair Store',
];

function notifyQuotaIfDetected(err: unknown) {
  const text = err instanceof Error ? err.message : String(err);
  if (
    text.includes('RESOURCE_EXHAUSTED') ||
    text.includes('OVER_QUERY_LIMIT') ||
    text.includes('429') ||
    text.includes('Quota')
  ) {
    window.dispatchEvent(new CustomEvent('gmp-quota-exceeded'));
  }
}

interface PlacesAutocompleteInputProps {
  onPlacePicked: (place: DiscoveredPlace) => void;
}

function PlacesAutocompleteInput({ onPlacePicked }: PlacesAutocompleteInputProps) {
  const map = useMap();
  const placesLibrary = useMapsLibrary('places');
  const containerRef = useRef<HTMLDivElement>(null);
  const onPlacePickedRef = useRef(onPlacePicked);
  onPlacePickedRef.current = onPlacePicked;

  useEffect(() => {
    if (!placesLibrary || !containerRef.current) return;

    const autocomplete = new placesLibrary.PlaceAutocompleteElement();
    autocomplete.style.width = '100%';
    containerRef.current.appendChild(autocomplete);

    const syncBounds = () => {
      if (!map) return;
      const bounds = map.getBounds();
      if (bounds) {
        autocomplete.locationBias = bounds.toJSON();
      }
    };

    syncBounds();
    const boundsListener = map ? map.addListener('bounds_changed', syncBounds) : null;

    const handleSelect = (e: Event) => {
      const event = e as GmpSelectEvent;
      const place = event.placePrediction.toPlace();
      void place
        .fetchFields({
          fields: ['id', 'displayName', 'formattedAddress', 'location', 'viewport'],
        })
        .then(() => {
          if (!place.location) return;
          if (map) {
            if (place.viewport) {
              map.fitBounds(place.viewport as Parameters<typeof map.fitBounds>[0]);
            } else {
              map.setCenter({ lat: place.location.lat(), lng: place.location.lng() });
              map.setZoom(14);
            }
          }
          onPlacePickedRef.current({
            placeId: place.id || '',
            name: place.displayName || 'Selected Storefront',
            formattedAddress: place.formattedAddress || 'Verified Google Place',
            lat: place.location.lat(),
            lng: place.location.lng(),
          });
        })
        .catch((err: unknown) => {
          notifyQuotaIfDetected(err);
          console.error('PlaceAutocomplete fetchFields error:', err);
        });
    };

    autocomplete.addEventListener('gmp-select', handleSelect);

    return () => {
      if (boundsListener) {
        boundsListener.remove();
      }
      autocomplete.removeEventListener('gmp-select', handleSelect);
      if (containerRef.current) {
        containerRef.current.innerHTML = '';
      }
    };
  }, [map, placesLibrary]);

  return (
    <div
      ref={containerRef}
      className="w-full min-h-[42px] rounded-lg border border-slate-200 bg-white overflow-hidden"
    />
  );
}

interface StoreMapControllerProps {
  stores: StoreLocation[];
  selectedStore: StoreLocation | null;
  pendingPlace: DiscoveredPlace | null;
  searchResults: DiscoveredPlace[];
  userLocation: { lat: number; lng: number } | null;
  showMap: boolean;
  onSelectStore: (store: StoreLocation | null) => void;
  onAddDiscoveredPlace: (place: DiscoveredPlace) => void;
  onSearchResults: (results: DiscoveredPlace[]) => void;
}

function StoreMapCanvas({
  stores,
  selectedStore,
  pendingPlace,
  searchResults,
  userLocation,
  showMap,
  onSelectStore,
  onAddDiscoveredPlace,
  onSearchResults,
}: StoreMapControllerProps) {
  const map = useMap();
  const placesLibrary = useMapsLibrary('places');
  const [searchQuery, setSearchQuery] = useState('');
  const [searching, setSearching] = useState(false);
  const [searchError, setSearchError] = useState('');
  const [activeInfoPlace, setActiveInfoPlace] = useState<DiscoveredPlace | null>(null);

  useEffect(() => {
    if (!map || !selectedStore) return;
    if (selectedStore.lat !== 0 || selectedStore.lng !== 0) {
      map.panTo({ lat: selectedStore.lat, lng: selectedStore.lng });
      map.setZoom(14);
    }
  }, [map, selectedStore]);

  useEffect(() => {
    if (!map || !userLocation) return;
    map.panTo(userLocation);
    map.setZoom(13);
  }, [map, userLocation]);

  const handleTextSearch = async (e: FormEvent) => {
    e.preventDefault();
    if (!placesLibrary || !searchQuery.trim()) return;
    setSearching(true);
    setSearchError('');
    try {
      const request: {
        textQuery: string;
        fields: string[];
        maxResultCount: number;
        language: string;
        region: string;
        locationBias?: { center: { lat: number; lng: number }; radius: number };
      } = {
        textQuery: searchQuery.trim(),
        fields: ['id', 'displayName', 'formattedAddress', 'location'],
        maxResultCount: 6,
        language: 'en-IN',
        region: 'in',
      };
      if (userLocation) {
        request.locationBias = { center: userLocation, radius: 25000 };
      }
      const { places } = (await placesLibrary.Place.searchByText(request)) as {
        places?: GmpPlace[];
      };
      const mapped: DiscoveredPlace[] = (places || [])
        .filter((p): p is GmpPlace & { location: GmpLatLng } => p.location != null)
        .map((p) => ({
          placeId: p.id || '',
          name: p.displayName || 'Store Location',
          formattedAddress: p.formattedAddress || 'Address available on Google Maps',
          lat: p.location.lat(),
          lng: p.location.lng(),
        }));
      onSearchResults(mapped);
      if (mapped.length > 0 && map) {
        map.panTo({ lat: mapped[0].lat, lng: mapped[0].lng });
        map.setZoom(12);
      } else if (mapped.length === 0) {
        setSearchError('No matching store locations found. Try adding a city name.');
      }
    } catch (err) {
      notifyQuotaIfDetected(err);
      setSearchError('Unable to query store locations right now.');
    } finally {
      setSearching(false);
    }
  };

  const mappableStores = stores.filter((s) => s.lat !== 0 || s.lng !== 0);

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
        <div>
          <label className="block text-xs font-medium text-slate-700 mb-1">
            Autocomplete & Pick Exact Store Address
          </label>
          <PlacesAutocompleteInput onPlacePicked={onAddDiscoveredPlace} />
        </div>
        <form onSubmit={handleTextSearch}>
          <label className="block text-xs font-medium text-slate-700 mb-1">
            Search Retail Locations Across a City
          </label>
          <div className="flex gap-2">
            <div className="relative flex-1">
              <Search
                className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2"
                aria-hidden="true"
              />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="e.g. laptop dealer in Koramangala, Bengaluru"
                className="w-full pl-9 pr-3 py-2 text-sm border border-slate-200 rounded-lg bg-white"
              />
            </div>
            <button
              type="submit"
              disabled={searching}
              className="px-4 py-2 text-sm font-medium text-white bg-slate-900 rounded-lg hover:bg-slate-800 disabled:opacity-60 whitespace-nowrap"
            >
              {searching ? 'Searching...' : 'Search'}
            </button>
          </div>
        </form>
      </div>

      {searchError && (
        <p className="text-xs text-amber-800 bg-amber-50 border border-amber-200 rounded-lg px-3 py-2">
          {searchError}
        </p>
      )}

      {showMap && (
        <div className="h-[420px] w-full rounded-xl overflow-hidden border border-slate-200 bg-slate-100">
          <GoogleMap
            defaultCenter={
              userLocation ||
              (mappableStores[0]
                ? { lat: mappableStores[0].lat, lng: mappableStores[0].lng }
                : DEFAULT_CENTER)
            }
            defaultZoom={userLocation || mappableStores[0] ? 12 : 5}
            mapId="DEMO_MAP_ID"
            internalUsageAttributionIds={['gmp_mcp_codeassist_v1_aistudio']}
            gestureHandling="greedy"
            className="w-full h-full"
          >
            {userLocation && (
              <AdvancedMarker position={userLocation} title="Your Current Location">
                <Pin background="#059669" borderColor="#ffffff" glyphColor="#ffffff" />
              </AdvancedMarker>
            )}

            {mappableStores.map((store) => (
              <AdvancedMarker
                key={store.id}
                position={{ lat: store.lat, lng: store.lng }}
                title={store.name}
                onClick={() => {
                  setActiveInfoPlace(null);
                  onSelectStore(store);
                }}
              >
                <Pin
                  background={selectedStore?.id === store.id ? '#1e40af' : '#0f172a'}
                  borderColor="#ffffff"
                  glyphColor="#ffffff"
                />
              </AdvancedMarker>
            ))}

            {pendingPlace && (
              <AdvancedMarker
                position={{ lat: pendingPlace.lat, lng: pendingPlace.lng }}
                title={pendingPlace.name}
              >
                <Pin background="#d97706" borderColor="#ffffff" glyphColor="#ffffff" />
              </AdvancedMarker>
            )}

            {searchResults.map((res, idx) => (
              <AdvancedMarker
                key={`${res.placeId || res.name}_${idx}`}
                position={{ lat: res.lat, lng: res.lng }}
                title={res.name}
                onClick={() => {
                  onSelectStore(null);
                  setActiveInfoPlace(res);
                }}
              >
                <Pin background="#0284c7" borderColor="#ffffff" glyphColor="#ffffff" />
              </AdvancedMarker>
            ))}

            {selectedStore && (selectedStore.lat !== 0 || selectedStore.lng !== 0) && (
              <InfoWindow
                position={{ lat: selectedStore.lat, lng: selectedStore.lng }}
                onCloseClick={() => onSelectStore(null)}
              >
                <div className="p-1 max-w-[220px] space-y-1">
                  <p className="text-sm font-semibold text-slate-900">
                    {selectedStore.name}
                  </p>
                  <p className="text-xs text-slate-600">{selectedStore.formattedAddress}</p>
                  {selectedStore.activeCampaign && (
                    <p className="text-xs font-medium text-blue-800">
                      Campaign: {selectedStore.activeCampaign}
                    </p>
                  )}
                </div>
              </InfoWindow>
            )}

            {activeInfoPlace && (
              <InfoWindow
                position={{ lat: activeInfoPlace.lat, lng: activeInfoPlace.lng }}
                onCloseClick={() => setActiveInfoPlace(null)}
              >
                <div className="p-1 max-w-[220px] space-y-2">
                  <p className="text-sm font-semibold text-slate-900">
                    {activeInfoPlace.name}
                  </p>
                  <p className="text-xs text-slate-600">
                    {activeInfoPlace.formattedAddress}
                  </p>
                  <button
                    type="button"
                    onClick={() => {
                      onAddDiscoveredPlace(activeInfoPlace);
                      setActiveInfoPlace(null);
                    }}
                    className="px-2.5 py-1 text-xs font-medium text-white bg-blue-800 rounded-md hover:bg-blue-900"
                  >
                    Select to Save Store
                  </button>
                </div>
              </InfoWindow>
            )}
          </GoogleMap>
        </div>
      )}
    </div>
  );
}

export function ClickPhotoStoresView({
  clients,
  selectedClientId,
  onSelectClient,
  stores,
  photos,
  onCreateStore,
  onDeleteStore,
  onCreatePhoto,
  onDeletePhoto,
}: ClickPhotoStoresViewProps) {
  const mapsApiKey = import.meta.env.VITE_GOOGLE_MAPS_API_KEY || '';
  const [activeTab, setActiveTab] = useState<'stores' | 'photo'>('stores');

  const activeClient =
    clients.find((c) => c.id === selectedClientId) || clients[0] || null;

  const clientStores = useMemo(
    () => (activeClient ? stores.filter((s) => s.clientId === activeClient.id) : []),
    [stores, activeClient]
  );

  const clientPhotos = useMemo(
    () => (activeClient ? photos.filter((p) => p.clientId === activeClient.id) : []),
    [photos, activeClient]
  );

  // Store Location Map, Permissions & Manual Input State
  const [selectedStore, setSelectedStore] = useState<StoreLocation | null>(null);
  const [pendingPlace, setPendingPlace] = useState<DiscoveredPlace | null>(null);
  const [searchResults, setSearchResults] = useState<DiscoveredPlace[]>([]);
  const [managerName, setManagerName] = useState('');
  const [storeCampaign, setStoreCampaign] = useState('Local Storefront Activation');
  const [storeStatus, setStoreStatus] = useState<StoreStatus>('active');
  const [savingStore, setSavingStore] = useState(false);
  const [storeNotice, setStoreNotice] = useState('');

  const [showMap, setShowMap] = useState<boolean>(Boolean(mapsApiKey));
  const [locationPermission, setLocationPermission] = useState<
    'granted' | 'prompt' | 'denied' | 'unsupported'
  >('prompt');
  const [cameraPermission, setCameraPermission] = useState<
    'granted' | 'prompt' | 'denied' | 'unsupported'
  >('prompt');
  const [userLocation, setUserLocation] = useState<{ lat: number; lng: number } | null>(
    null
  );
  const [locatingGps, setLocatingGps] = useState(false);
  const [permissionNotice, setPermissionNotice] = useState('');

  // Manual Input Location Form State
  const [manualName, setManualName] = useState('');
  const [manualAddress, setManualAddress] = useState('');
  const [manualManager, setManualManager] = useState('');
  const [manualCampaign, setManualCampaign] = useState('Flipkart CLT & Refurbished Devices');
  const [manualStatus, setManualStatus] = useState<StoreStatus>('active');
  const [manualLat, setManualLat] = useState('');
  const [manualLng, setManualLng] = useState('');
  const [savingManualStore, setSavingManualStore] = useState(false);
  const [manualError, setManualError] = useState('');

  // Click Photo Studio State
  const videoRef = useRef<HTMLVideoElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const streamRef = useRef<MediaStream | null>(null);

  const [cameraActive, setCameraActive] = useState(false);
  const [cameraError, setCameraError] = useState('');
  const [capturedDataUrl, setCapturedDataUrl] = useState<string | null>(null);
  const [captureMethod, setCaptureMethod] = useState<'camera' | 'upload'>('camera');
  const [photoStoreId, setPhotoStoreId] = useState('');
  const [photoCampaign, setPhotoCampaign] = useState('Storefront Visual Audit');
  const [photoCategory, setPhotoCategory] = useState<PhotoCategory>('Storefront');
  const [photoCaption, setPhotoCaption] = useState('');
  const [photoFilterCategory, setPhotoFilterCategory] = useState<'ALL' | PhotoCategory>('ALL');
  const [savingPhoto, setSavingPhoto] = useState(false);
  const [photoNotice, setPhotoNotice] = useState('');

  const stopCamera = useCallback(() => {
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((t) => t.stop());
      streamRef.current = null;
    }
    if (videoRef.current) {
      videoRef.current.srcObject = null;
    }
    setCameraActive(false);
  }, []);

  useEffect(() => {
    return () => {
      stopCamera();
    };
  }, [stopCamera]);

  useEffect(() => {
    if (typeof navigator === 'undefined') return;
    if (!('geolocation' in navigator)) {
      setLocationPermission('unsupported');
    }
    if (!navigator.permissions?.query) return;

    let geoStatus: PermissionStatus | null = null;
    let camStatus: PermissionStatus | null = null;

    navigator.permissions
      .query({ name: 'geolocation' })
      .then((status) => {
        geoStatus = status;
        setLocationPermission(status.state);
        status.onchange = () => setLocationPermission(status.state);
      })
      .catch(() => undefined);

    navigator.permissions
      .query({ name: 'camera' as PermissionName })
      .then((status) => {
        camStatus = status;
        setCameraPermission(status.state);
        status.onchange = () => setCameraPermission(status.state);
      })
      .catch(() => undefined);

    return () => {
      if (geoStatus) geoStatus.onchange = null;
      if (camStatus) camStatus.onchange = null;
    };
  }, []);

  const requestLocationPermission = () => {
    setPermissionNotice('');
    if (!('geolocation' in navigator)) {
      setLocationPermission('unsupported');
      setPermissionNotice('Geolocation is not supported in this browser.');
      return;
    }
    setLocatingGps(true);
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        const coords = {
          lat: Number(pos.coords.latitude.toFixed(6)),
          lng: Number(pos.coords.longitude.toFixed(6)),
        };
        setUserLocation(coords);
        setLocationPermission('granted');
        setManualLat(String(coords.lat));
        setManualLng(String(coords.lng));
        setPermissionNotice(
          `Location access granted (${coords.lat}, ${coords.lng}). Coordinates filled below.`
        );
        setLocatingGps(false);
      },
      (err) => {
        if (err.code === err.PERMISSION_DENIED) {
          setLocationPermission('denied');
          setPermissionNotice(
            'Location permission blocked. Allow location access in your browser site settings or enter the address manually below.'
          );
        } else {
          setPermissionNotice(
            'Unable to read GPS signal right now. You can still enter your store address manually below.'
          );
        }
        setLocatingGps(false);
      },
      { enableHighAccuracy: true, timeout: 10000 }
    );
  };

  const handleSaveManualStore = async (e: FormEvent) => {
    e.preventDefault();
    if (!activeClient) return;
    setManualError('');
    setStoreNotice('');

    if (manualName.trim().length < 2) {
      setManualError('Please enter a store or dealer name (at least 2 characters).');
      return;
    }
    if (manualAddress.trim().length < 4) {
      setManualError('Please enter the store address, area, and city.');
      return;
    }

    const parsedLat = manualLat.trim() ? Number(manualLat) : 0;
    const parsedLng = manualLng.trim() ? Number(manualLng) : 0;
    if (
      Number.isNaN(parsedLat) ||
      Number.isNaN(parsedLng) ||
      parsedLat < -90 ||
      parsedLat > 90 ||
      parsedLng < -180 ||
      parsedLng > 180
    ) {
      setManualError('Please enter valid latitude (-90 to 90) and longitude (-180 to 180).');
      return;
    }

    setSavingManualStore(true);
    try {
      await onCreateStore({
        clientId: activeClient.id,
        placeId: `manual_${Date.now()}`,
        name: manualName.trim(),
        formattedAddress: manualAddress.trim(),
        lat: parsedLat,
        lng: parsedLng,
        managerName: manualManager.trim() || 'Store Manager',
        activeCampaign: manualCampaign.trim() || 'Flipkart CLT & Refurbished Devices',
        status: manualStatus,
      });
      setStoreNotice(`Added "${manualName.trim()}" to ${activeClient.name} store locations.`);
      setManualName('');
      setManualAddress('');
      setManualManager('');
      setManualLat('');
      setManualLng('');
    } finally {
      setSavingManualStore(false);
    }
  };

  const startCamera = async () => {
    setCameraError('');
    setCapturedDataUrl(null);
    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
      setCameraError(
        'Camera capture is unavailable in this browser. Use Upload Photo File below.'
      );
      return;
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: 'environment', width: { ideal: 1280 }, height: { ideal: 960 } },
        audio: false,
      });
      streamRef.current = stream;
      setCameraActive(true);
      requestAnimationFrame(() => {
        if (videoRef.current) {
          videoRef.current.srcObject = stream;
          void videoRef.current.play();
        }
      });
    } catch {
      setCameraError(
        'Camera permission was denied or no camera was detected. Use Upload Photo File instead.'
      );
    }
  };

  const handleClickShutter = () => {
    const video = videoRef.current;
    const canvas = canvasRef.current;
    if (!video || !canvas) return;
    const width = video.videoWidth || 1280;
    const height = video.videoHeight || 720;
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    ctx.drawImage(video, 0, 0, width, height);
    const dataUrl = canvas.toDataURL('image/jpeg', 0.88);
    setCapturedDataUrl(dataUrl);
    setCaptureMethod('camera');
    stopCamera();
  };

  const handleFileUpload = (e: ChangeEvent<HTMLInputElement>) => {
    setCameraError('');
    const file = e.target.files?.[0];
    if (!file) return;
    if (!['image/jpeg', 'image/png', 'image/webp'].includes(file.type)) {
      setCameraError('Please choose a JPEG, PNG, or WebP photo.');
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        setCapturedDataUrl(reader.result);
        setCaptureMethod('upload');
        stopCamera();
      }
    };
    reader.readAsDataURL(file);
  };

  const handleSaveStore = async (e: FormEvent) => {
    e.preventDefault();
    if (!activeClient || !pendingPlace) return;
    setSavingStore(true);
    setStoreNotice('');
    try {
      await onCreateStore({
        clientId: activeClient.id,
        placeId: pendingPlace.placeId,
        name: pendingPlace.name,
        formattedAddress: pendingPlace.formattedAddress,
        lat: pendingPlace.lat,
        lng: pendingPlace.lng,
        managerName: managerName.trim() || 'Store Manager',
        activeCampaign: storeCampaign.trim() || 'Local Storefront Activation',
        status: storeStatus,
      });
      setStoreNotice(`Saved "${pendingPlace.name}" to ${activeClient.name} store locations.`);
      setPendingPlace(null);
      setManagerName('');
    } finally {
      setSavingStore(false);
    }
  };

  const handleSavePhoto = async (e: FormEvent) => {
    e.preventDefault();
    if (!activeClient || !capturedDataUrl) return;
    setSavingPhoto(true);
    setPhotoNotice('');
    setCameraError('');
    try {
      let imageUrl = capturedDataUrl;
      try {
        const uploadRes = await fetch('/api/photos', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ dataUrl: capturedDataUrl }),
        });
        const contentType = uploadRes.headers.get('content-type') || '';
        if (contentType.includes('application/json')) {
          const uploadData = (await uploadRes.json()) as { url?: string; error?: string };
          if (!uploadRes.ok || !uploadData.url) {
            throw new Error(uploadData.error || 'Failed to upload photo.');
          }
          imageUrl = uploadData.url;
        }
      } catch (uploadErr) {
        if (uploadErr instanceof Error && uploadErr.message !== 'Failed to fetch') {
          throw uploadErr;
        }
      }

      const linkedStore = clientStores.find((s) => s.id === photoStoreId);
      await onCreatePhoto({
        clientId: activeClient.id,
        storeId: linkedStore?.id || '',
        storeName: linkedStore?.name || 'General Storefront',
        campaignName: photoCampaign.trim() || 'Storefront Visual Audit',
        caption: photoCaption.trim() || `${photoCategory} field capture`,
        category: photoCategory,
        imageUrl,
        capturedVia: captureMethod,
      });

      setPhotoNotice('Click Photo saved to client storefront gallery.');
      setCapturedDataUrl(null);
      setPhotoCaption('');
    } catch (err) {
      setCameraError(err instanceof Error ? err.message : 'Unable to save photo.');
    } finally {
      setSavingPhoto(false);
    }
  };

  const filteredPhotos = useMemo(() => {
    if (photoFilterCategory === 'ALL') return clientPhotos;
    return clientPhotos.filter((p) => p.category === photoFilterCategory);
  }, [clientPhotos, photoFilterCategory]);

  return (
    <div className="max-w-7xl mx-auto px-6 py-10 space-y-8">
      {/* Header & Workspace Mode Switch */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 border-b border-slate-200 pb-6">
        <div>
          <p className="text-xs font-medium text-slate-500">
            Workspace / Store Operations & Field Media
          </p>
          <h1 className="mt-1 text-2xl sm:text-3xl font-semibold tracking-tight text-slate-900">
            Client Store Locations & Click Photo Studio
          </h1>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          {clients.length > 0 && (
            <select
              aria-label="Select client for stores and photos"
              value={activeClient?.id || ''}
              onChange={(e) => {
                onSelectClient(e.target.value);
                setSelectedStore(null);
              }}
              className="px-3.5 py-2 text-sm font-medium bg-white border border-slate-200 rounded-lg text-slate-800"
            >
              {clients.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
            </select>
          )}

          <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-lg">
            <button
              type="button"
              onClick={() => setActiveTab('photo')}
              className={`inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                activeTab === 'photo'
                  ? 'bg-white text-slate-900 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <Camera className="w-3.5 h-3.5" aria-hidden="true" />
              Click Photo ({clientPhotos.length})
            </button>
          </div>
        </div>
      </div>

      {!activeClient ? (
        <div className="bg-white border border-slate-200 rounded-xl p-8 text-center text-sm text-slate-600">
          Please create or load a client account on the Client Dashboard tab first.
        </div>
      ) : activeTab === 'stores' ? (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
          {/* Permissions, Google Places Search, Interactive Map & Manual Location Entry */}
          <div className="lg:col-span-8 space-y-5">
            {/* Map & Browser Permissions Control Bar */}
            <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-4">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div className="flex items-start gap-2.5">
                  <ShieldCheck
                    className="w-5 h-5 text-blue-800 shrink-0 mt-0.5"
                    aria-hidden="true"
                  />
                  <div>
                    <h2 className="text-sm font-semibold text-slate-900">
                      Location & Map Permissions
                    </h2>
                    <p className="text-xs text-slate-500">
                      Grant browser location permission to detect store GPS coordinates and center
                      Google Maps, or toggle the interactive map view.
                    </p>
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-2 shrink-0">
                  <button
                    type="button"
                    onClick={requestLocationPermission}
                    disabled={locatingGps}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-white bg-blue-800 rounded-lg hover:bg-blue-900 disabled:opacity-60 transition-colors whitespace-nowrap"
                  >
                    <LocateFixed className="w-3.5 h-3.5" aria-hidden="true" />
                    {locatingGps ? 'Detecting GPS...' : 'Allow Location Access'}
                  </button>

                  {mapsApiKey && (
                    <button
                      type="button"
                      onClick={() => setShowMap((prev) => !prev)}
                      className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-slate-800 bg-slate-100 rounded-lg hover:bg-slate-200 transition-colors whitespace-nowrap"
                    >
                      {showMap ? (
                        <>
                          <EyeOff className="w-3.5 h-3.5" aria-hidden="true" />
                          Hide Map
                        </>
                      ) : (
                        <>
                          <Eye className="w-3.5 h-3.5" aria-hidden="true" />
                          Show Map
                        </>
                      )}
                    </button>
                  )}
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 pt-2 border-t border-slate-100 text-xs">
                <div className="flex items-center justify-between bg-slate-50 rounded-lg px-3 py-2">
                  <span className="text-slate-600">GPS Location</span>
                  <span
                    className={`font-medium ${
                      locationPermission === 'granted'
                        ? 'text-emerald-700'
                        : locationPermission === 'denied'
                          ? 'text-red-700'
                          : 'text-amber-700'
                    }`}
                  >
                    {locationPermission === 'granted'
                      ? 'Allowed'
                      : locationPermission === 'denied'
                        ? 'Blocked'
                        : locationPermission === 'unsupported'
                          ? 'Unavailable'
                          : 'Prompt'}
                  </span>
                </div>

                <div className="flex items-center justify-between bg-slate-50 rounded-lg px-3 py-2">
                  <span className="text-slate-600">Camera Access</span>
                  <span
                    className={`font-medium ${
                      cameraPermission === 'granted'
                        ? 'text-emerald-700'
                        : cameraPermission === 'denied'
                          ? 'text-red-700'
                          : 'text-slate-700'
                    }`}
                  >
                    {cameraPermission === 'granted'
                      ? 'Allowed'
                      : cameraPermission === 'denied'
                        ? 'Blocked'
                        : 'Ask on Capture'}
                  </span>
                </div>

                <div className="flex items-center justify-between bg-slate-50 rounded-lg px-3 py-2">
                  <span className="text-slate-600">Google Maps API</span>
                  <span
                    className={`font-medium ${
                      mapsApiKey ? 'text-emerald-700' : 'text-amber-700'
                    }`}
                  >
                    {mapsApiKey ? 'Connected' : 'Key Missing'}
                  </span>
                </div>
              </div>

              {permissionNotice && (
                <p className="text-xs text-slate-700 bg-blue-50 border border-blue-200 rounded-lg px-3 py-2">
                  {permissionNotice}
                </p>
              )}
            </div>

            {mapsApiKey ? (
              <APIProvider apiKey={mapsApiKey} language="en" region="IN">
                <StoreMapCanvas
                  stores={clientStores}
                  selectedStore={selectedStore}
                  pendingPlace={pendingPlace}
                  searchResults={searchResults}
                  userLocation={userLocation}
                  showMap={showMap}
                  onSelectStore={setSelectedStore}
                  onAddDiscoveredPlace={setPendingPlace}
                  onSearchResults={setSearchResults}
                />
              </APIProvider>
            ) : (
              <div className="rounded-xl border border-slate-200 bg-white p-5 flex items-start gap-3">
                <MapPin className="w-5 h-5 text-slate-400 shrink-0 mt-0.5" aria-hidden="true" />
                <div className="space-y-1">
                  <p className="text-sm font-medium text-slate-900">
                    Google Maps API key not configured
                  </p>
                  <p className="text-xs text-slate-500">
                    Set <code className="font-mono">VITE_GOOGLE_MAPS_API_KEY</code> in your Netlify
                    site environment variables and redeploy to enable interactive map pins and
                    Places search. You can still input store locations directly below.
                  </p>
                </div>
              </div>
            )}

            {/* Search results quick-add strip */}
            {searchResults.length > 0 && (
              <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-3">
                <div className="flex items-center justify-between">
                  <h2 className="text-sm font-semibold text-slate-900">
                    Discovered Google Places Results
                  </h2>
                  <button
                    type="button"
                    onClick={() => setSearchResults([])}
                    className="text-xs text-slate-500 hover:text-slate-800"
                  >
                    Clear Results
                  </button>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  {searchResults.map((res, idx) => (
                    <div
                      key={`${res.placeId || res.name}_${idx}`}
                      className="p-3 border border-slate-200 rounded-lg flex items-start justify-between gap-3"
                    >
                      <div className="min-w-0">
                        <p className="text-sm font-medium text-slate-900 truncate">
                          {res.name}
                        </p>
                        <p className="text-xs text-slate-500 line-clamp-2">
                          {res.formattedAddress}
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() => setPendingPlace(res)}
                        className="px-2.5 py-1.5 text-xs font-medium text-white bg-blue-800 rounded-md hover:bg-blue-900 shrink-0"
                      >
                        Add Store
                      </button>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {/* Direct Input Store Location Form */}
            <form
              onSubmit={handleSaveManualStore}
              className="bg-white border border-slate-200 rounded-xl p-6 space-y-4"
            >
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                <div>
                  <p className="text-xs font-medium text-blue-800">Direct Store Entry</p>
                  <h2 className="text-base font-semibold text-slate-900">
                    Input Store / Dealer Location
                  </h2>
                </div>
                <button
                  type="button"
                  onClick={requestLocationPermission}
                  disabled={locatingGps}
                  className="inline-flex items-center gap-1.5 text-xs font-medium text-blue-800 hover:underline self-start sm:self-auto"
                >
                  <LocateFixed className="w-3.5 h-3.5" aria-hidden="true" />
                  {locatingGps ? 'Detecting GPS...' : 'Fill My Current GPS Coordinates'}
                </button>
              </div>

              {manualError && (
                <div className="p-3 text-xs text-red-700 bg-red-50 border border-red-200 rounded-lg">
                  {manualError}
                </div>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Store / Dealership Name
                  </label>
                  <input
                    type="text"
                    required
                    value={manualName}
                    onChange={(e) => setManualName(e.target.value)}
                    placeholder="Deccan Laptop & Refurbished Mobile Hub"
                    className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Store Manager / Contact Name
                  </label>
                  <input
                    type="text"
                    value={manualManager}
                    onChange={(e) => setManualManager(e.target.value)}
                    placeholder="Kavya Iyer"
                    className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Full Store Address, City & PIN Code
                </label>
                <input
                  type="text"
                  required
                  value={manualAddress}
                  onChange={(e) => setManualAddress(e.target.value)}
                  placeholder="No. 42, SP Road, Bengaluru, Karnataka 560002"
                  className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
                <div className="sm:col-span-2">
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Partner Category / Campaign
                  </label>
                  <select
                    value={manualCampaign}
                    onChange={(e) => setManualCampaign(e.target.value)}
                    className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg bg-white"
                  >
                    <option value="Flipkart CLT & Refurbished Devices">
                      Flipkart CLT & Refurbished Devices
                    </option>
                    <option value="Amazon Partner & Global iPhones">
                      Amazon Partner & Global iPhones
                    </option>
                    <option value="Dealer for Laptop">Dealer for Laptop</option>
                    <option value="Refurbished Mobile">Refurbished Mobile</option>
                    <option value="Second Hand Mobile">Second Hand Mobile</option>
                    <option value="Repair Store">Repair Store</option>
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Latitude (Optional)
                  </label>
                  <input
                    type="number"
                    step="any"
                    value={manualLat}
                    onChange={(e) => setManualLat(e.target.value)}
                    placeholder="12.9716"
                    className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg font-mono"
                  />
                </div>

                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Longitude (Optional)
                  </label>
                  <input
                    type="number"
                    step="any"
                    value={manualLng}
                    onChange={(e) => setManualLng(e.target.value)}
                    placeholder="77.5946"
                    className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg font-mono"
                  />
                </div>
              </div>

              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pt-1">
                <div className="flex items-center gap-2">
                  <label className="text-xs font-medium text-slate-700">Status:</label>
                  <select
                    value={manualStatus}
                    onChange={(e) => setManualStatus(e.target.value as StoreStatus)}
                    className="px-3 py-1.5 text-xs border border-slate-200 rounded-lg bg-white"
                  >
                    <option value="active">Active</option>
                    <option value="opening">Opening Soon</option>
                    <option value="paused">Paused</option>
                  </select>
                </div>

                <button
                  type="submit"
                  disabled={savingManualStore}
                  className="inline-flex items-center justify-center gap-1.5 px-5 py-2.5 text-sm font-medium text-white bg-slate-900 rounded-lg hover:bg-slate-800 disabled:opacity-60 transition-colors whitespace-nowrap"
                >
                  <Plus className="w-4 h-4" aria-hidden="true" />
                  {savingManualStore ? 'Saving Location...' : 'Add Store Location'}
                </button>
              </div>
            </form>
          </div>

          {/* Right Sidebar: Save Pending Store + Saved Client Stores List */}
          <div className="lg:col-span-4 space-y-6">
            {storeNotice && (
              <div className="p-3 text-xs text-emerald-800 bg-emerald-50 border border-emerald-200 rounded-lg flex items-center gap-2">
                <CheckCircle2 className="w-4 h-4 shrink-0" aria-hidden="true" />
                <span>{storeNotice}</span>
              </div>
            )}

            {pendingPlace && (
              <form
                onSubmit={handleSaveStore}
                className="bg-white border border-blue-800/30 rounded-xl p-5 space-y-4"
              >
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <p className="text-xs font-medium text-blue-800">
                      New Client Store Location
                    </p>
                    <h2 className="text-base font-semibold text-slate-900">
                      {pendingPlace.name}
                    </h2>
                    <p className="text-xs text-slate-500 mt-0.5">
                      {pendingPlace.formattedAddress}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => setPendingPlace(null)}
                    aria-label="Dismiss selected location"
                    className="text-slate-400 hover:text-slate-700"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>

                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Store Manager Name
                  </label>
                  <input
                    type="text"
                    value={managerName}
                    onChange={(e) => setManagerName(e.target.value)}
                    placeholder="Kavya Iyer"
                    className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg"
                  />
                </div>

                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Active Storefront Campaign
                  </label>
                  <input
                    type="text"
                    value={storeCampaign}
                    onChange={(e) => setStoreCampaign(e.target.value)}
                    className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg"
                  />
                </div>

                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Store Status
                  </label>
                  <select
                    value={storeStatus}
                    onChange={(e) => setStoreStatus(e.target.value as StoreStatus)}
                    className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg bg-white"
                  >
                    <option value="active">Active</option>
                    <option value="opening">Opening Soon</option>
                    <option value="paused">Paused</option>
                  </select>
                </div>

                <button
                  type="submit"
                  disabled={savingStore}
                  className="w-full px-4 py-2 text-sm font-medium text-white bg-blue-800 rounded-lg hover:bg-blue-900 disabled:opacity-60"
                >
                  {savingStore ? 'Saving Store...' : 'Save to Client Stores'}
                </button>
              </form>
            )}

            <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
              <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between">
                <h2 className="text-sm font-semibold text-slate-900">
                  {activeClient.name} Store Locations
                </h2>
                <span className="font-mono text-xs text-slate-500 tabular-nums">
                  {clientStores.length}
                </span>
              </div>

              {clientStores.length === 0 ? (
                <div className="p-6 text-center space-y-2">
                  <p className="text-sm font-medium text-slate-900">
                    No client stores pinned yet
                  </p>
                  <p className="text-xs text-slate-500 leading-relaxed">
                    Use the Google Places Autocomplete box or Search bar above the map to
                    locate and save real store addresses for {activeClient.name}.
                  </p>
                </div>
              ) : (
                <div className="divide-y divide-slate-100 max-h-[440px] overflow-y-auto">
                  {clientStores.map((store) => {
                    const isSelected = selectedStore?.id === store.id;
                    const linkedPhotoCount = clientPhotos.filter(
                      (p) => p.storeId === store.id
                    ).length;
                    return (
                      <div
                        key={store.id}
                        className={`p-4 space-y-2 transition-colors ${
                          isSelected ? 'bg-blue-50/60' : 'hover:bg-slate-50'
                        }`}
                      >
                        <div className="flex items-start justify-between gap-2">
                          <button
                            type="button"
                            onClick={() => setSelectedStore(store)}
                            className="text-left min-w-0 flex-1"
                          >
                            <p className="text-sm font-semibold text-slate-900 truncate">
                              {store.name}
                            </p>
                            <p className="text-xs text-slate-500 mt-0.5">
                              {store.formattedAddress}
                            </p>
                          </button>
                          <button
                            type="button"
                            onClick={() => void onDeleteStore(store.id)}
                            aria-label={`Remove ${store.name}`}
                            className="text-slate-400 hover:text-red-600 p-1"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>

                        <div className="flex items-center justify-between text-xs text-slate-500 pt-1">
                          <span>
                            {store.managerName || 'Manager'} ·{' '}
                            <span className="font-mono tabular-nums">
                              {linkedPhotoCount} photos
                            </span>
                          </span>
                          <button
                            type="button"
                            onClick={() => {
                              setPhotoStoreId(store.id);
                              setActiveTab('photo');
                            }}
                            className="inline-flex items-center gap-1 font-medium text-blue-800 hover:underline"
                          >
                            <Camera className="w-3.5 h-3.5" aria-hidden="true" />
                            Click Photo
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          </div>
        </div>
      ) : (
        /* Click Photo Studio & Gallery Tab */
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
          {/* Left: Live Camera & Upload Capture */}
          <div className="lg:col-span-5 bg-white border border-slate-200 rounded-xl p-6 space-y-5">
            <div className="space-y-1">
              <p className="text-xs font-medium text-blue-800">Click Photo Capture</p>
              <h2 className="text-lg font-semibold text-slate-900">
                Storefront & Display Photo Studio
              </h2>
              <p className="text-xs text-slate-500">
                Capture a live camera snapshot or upload a storefront merchandising photo
                linked to {activeClient.name}.
              </p>
            </div>

            {cameraError && (
              <div className="p-3 text-xs text-amber-800 bg-amber-50 border border-amber-200 rounded-lg">
                {cameraError}
              </div>
            )}
            {photoNotice && (
              <div className="p-3 text-xs text-emerald-800 bg-emerald-50 border border-emerald-200 rounded-lg flex items-center gap-2">
                <CheckCircle2 className="w-4 h-4 shrink-0" aria-hidden="true" />
                <span>{photoNotice}</span>
              </div>
            )}

            {/* Camera / Preview Viewport */}
            <div className="relative aspect-[4/3] w-full rounded-lg overflow-hidden border border-slate-200 bg-slate-950 flex items-center justify-center">
              {capturedDataUrl ? (
                <img
                  src={capturedDataUrl}
                  alt="Captured storefront preview"
                  className="w-full h-full object-cover"
                />
              ) : cameraActive ? (
                <video
                  ref={videoRef}
                  playsInline
                  muted
                  className="w-full h-full object-cover"
                />
              ) : (
                <div className="text-center p-6 space-y-3">
                  <Camera className="w-8 h-8 text-slate-400 mx-auto" aria-hidden="true" />
                  <p className="text-xs text-slate-300">
                    Start your camera to click a live storefront photo, or upload an image file.
                  </p>
                </div>
              )}
              <canvas ref={canvasRef} className="hidden" />
            </div>

            {/* Camera & Upload Action Controls */}
            <div className="flex flex-wrap items-center gap-3">
              {!cameraActive && !capturedDataUrl && (
                <button
                  type="button"
                  onClick={() => void startCamera()}
                  className="inline-flex items-center gap-2 px-4 py-2 text-sm font-medium text-white bg-blue-800 rounded-lg hover:bg-blue-900 transition-colors"
                >
                  <Camera className="w-4 h-4" aria-hidden="true" />
                  Start Camera
                </button>
              )}

              {cameraActive && (
                <>
                  <button
                    type="button"
                    onClick={handleClickShutter}
                    className="inline-flex items-center gap-2 px-4 py-2 text-sm font-medium text-white bg-blue-800 rounded-lg hover:bg-blue-900 transition-colors"
                  >
                    <Camera className="w-4 h-4" aria-hidden="true" />
                    Click Photo
                  </button>
                  <button
                    type="button"
                    onClick={stopCamera}
                    className="px-3.5 py-2 text-sm font-medium text-slate-700 bg-slate-100 rounded-lg hover:bg-slate-200"
                  >
                    Stop
                  </button>
                </>
              )}

              {capturedDataUrl && (
                <button
                  type="button"
                  onClick={() => {
                    setCapturedDataUrl(null);
                    void startCamera();
                  }}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 text-sm font-medium text-slate-700 bg-slate-100 rounded-lg hover:bg-slate-200"
                >
                  <RefreshCw className="w-4 h-4" aria-hidden="true" />
                  Retake
                </button>
              )}

              <label className="inline-flex items-center gap-2 px-3.5 py-2 text-sm font-medium text-slate-800 bg-white border border-slate-200 rounded-lg hover:bg-slate-50 cursor-pointer">
                <Upload className="w-4 h-4" aria-hidden="true" />
                Upload Photo
                <input
                  type="file"
                  accept="image/jpeg,image/png,image/webp"
                  onChange={handleFileUpload}
                  className="sr-only"
                />
              </label>
            </div>

            {/* Metadata & Save Form */}
            <form onSubmit={handleSavePhoto} className="space-y-3 pt-3 border-t border-slate-100">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Client Store Location
                  </label>
                  <select
                    value={photoStoreId}
                    onChange={(e) => setPhotoStoreId(e.target.value)}
                    className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg bg-white"
                  >
                    <option value="">General Storefront</option>
                    {clientStores.map((s) => (
                      <option key={s.id} value={s.id}>
                        {s.name}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Photo Category
                  </label>
                  <select
                    value={photoCategory}
                    onChange={(e) => setPhotoCategory(e.target.value as PhotoCategory)}
                    className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg bg-white"
                  >
                    {PHOTO_CATEGORIES.map((cat) => (
                      <option key={cat} value={cat}>
                        {cat}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Campaign Name
                </label>
                <input
                  type="text"
                  required
                  value={photoCampaign}
                  onChange={(e) => setPhotoCampaign(e.target.value)}
                  className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Field Notes / Caption
                </label>
                <input
                  type="text"
                  required
                  value={photoCaption}
                  onChange={(e) => setPhotoCaption(e.target.value)}
                  placeholder="Front window QR display installed at main entrance"
                  className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg"
                />
              </div>

              <button
                type="submit"
                disabled={!capturedDataUrl || savingPhoto}
                className="w-full px-4 py-2.5 text-sm font-medium text-white bg-slate-900 rounded-lg hover:bg-slate-800 disabled:opacity-40 transition-colors"
              >
                {savingPhoto ? 'Saving Click Photo...' : 'Save Click Photo to Gallery'}
              </button>
            </form>
          </div>

          {/* Right: Storefront Photo Gallery */}
          <div className="lg:col-span-7 space-y-5">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <h2 className="text-base font-semibold text-slate-900">
                Storefront Photo Log · {activeClient.name}
              </h2>
              <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-lg overflow-x-auto">
                <button
                  type="button"
                  onClick={() => setPhotoFilterCategory('ALL')}
                  className={`px-3 py-1 text-xs font-medium rounded-md whitespace-nowrap ${
                    photoFilterCategory === 'ALL'
                      ? 'bg-white text-slate-900 shadow-xs'
                      : 'text-slate-600'
                  }`}
                >
                  All
                </button>
                {PHOTO_CATEGORIES.map((cat) => (
                  <button
                    key={cat}
                    type="button"
                    onClick={() => setPhotoFilterCategory(cat)}
                    className={`px-3 py-1 text-xs font-medium rounded-md whitespace-nowrap ${
                      photoFilterCategory === cat
                        ? 'bg-white text-slate-900 shadow-xs'
                        : 'text-slate-600'
                    }`}
                  >
                    {cat}
                  </button>
                ))}
              </div>
            </div>

            {filteredPhotos.length === 0 ? (
              <div className="bg-white border border-slate-200 rounded-xl p-10 text-center space-y-2">
                <p className="text-sm font-medium text-slate-900">
                  No storefront photos in this view
                </p>
                <p className="text-xs text-slate-500">
                  Click a live photo with your camera or upload an image on the left to log
                  campaign proof.
                </p>
              </div>
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-5">
                {filteredPhotos.map((photo) => (
                  <div
                    key={photo.id}
                    className="bg-white border border-slate-200 rounded-xl overflow-hidden flex flex-col"
                  >
                    <div className="p-4 flex-1 flex flex-col justify-between space-y-3">
                      <div>
                        <p className="text-xs text-slate-500">
                          {photo.category} · {photo.storeName || 'Storefront'}
                        </p>
                        <p className="mt-1 text-sm font-medium text-slate-900">
                          {photo.caption}
                        </p>
                        <p className="mt-0.5 text-xs text-slate-500">
                          {photo.campaignName}
                        </p>
                      </div>
                      <div className="pt-2 border-t border-slate-100 flex items-center justify-between text-xs text-slate-500">
                        <span className="capitalize">Source: {photo.capturedVia}</span>
                        <button
                          type="button"
                          onClick={() => void onDeletePhoto(photo.id)}
                          className="text-slate-400 hover:text-red-600 inline-flex items-center gap-1"
                        >
                          <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                          Delete
                        </button>
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
