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
} from 'lucide-react';
import type {
  ClientAccount,
  PhotoCategory,
  StoreLocation,
  StorePhoto,
  StoreStatus,
} from '../types';

interface ClickPhotoStoresViewProps {
  isSignedIn: boolean;
  onSignIn: () => void;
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
  onSelectStore: (store: StoreLocation | null) => void;
  onAddDiscoveredPlace: (place: DiscoveredPlace) => void;
  onSearchResults: (results: DiscoveredPlace[]) => void;
}

function StoreMapCanvas({
  stores,
  selectedStore,
  pendingPlace,
  searchResults,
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
    map.panTo({ lat: selectedStore.lat, lng: selectedStore.lng });
    map.setZoom(14);
  }, [map, selectedStore]);

  const handleTextSearch = async (e: FormEvent) => {
    e.preventDefault();
    if (!placesLibrary || !searchQuery.trim()) return;
    setSearching(true);
    setSearchError('');
    try {
      const request = {
        textQuery: searchQuery.trim(),
        fields: ['id', 'displayName', 'formattedAddress', 'location'],
        maxResultCount: 6,
        language: 'en-IN',
        region: 'in',
      };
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
                placeholder="e.g. specialty coffee in Indiranagar, Bengaluru"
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

      <div className="h-[460px] w-full rounded-xl overflow-hidden border border-slate-200 bg-slate-100">
        <GoogleMap
          defaultCenter={
            stores[0] ? { lat: stores[0].lat, lng: stores[0].lng } : DEFAULT_CENTER
          }
          defaultZoom={stores[0] ? 12 : 5}
          mapId="DEMO_MAP_ID"
          internalUsageAttributionIds={['gmp_mcp_codeassist_v1_aistudio']}
          gestureHandling="greedy"
          className="w-full h-full"
        >
          {stores.map((store) => (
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

          {selectedStore && (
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
    </div>
  );
}

export function ClickPhotoStoresView({
  isSignedIn,
  onSignIn,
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

  // Store Location Map State
  const [selectedStore, setSelectedStore] = useState<StoreLocation | null>(null);
  const [pendingPlace, setPendingPlace] = useState<DiscoveredPlace | null>(null);
  const [searchResults, setSearchResults] = useState<DiscoveredPlace[]>([]);
  const [managerName, setManagerName] = useState('');
  const [storeCampaign, setStoreCampaign] = useState('Local Storefront Activation');
  const [storeStatus, setStoreStatus] = useState<StoreStatus>('active');
  const [savingStore, setSavingStore] = useState(false);
  const [storeNotice, setStoreNotice] = useState('');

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
      const uploadRes = await fetch('/api/photos', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ dataUrl: capturedDataUrl }),
      });
      const uploadData = (await uploadRes.json()) as { url?: string; error?: string };
      if (!uploadRes.ok || !uploadData.url) {
        throw new Error(uploadData.error || 'Failed to upload photo.');
      }

      const linkedStore = clientStores.find((s) => s.id === photoStoreId);
      await onCreatePhoto({
        clientId: activeClient.id,
        storeId: linkedStore?.id || '',
        storeName: linkedStore?.name || 'General Storefront',
        campaignName: photoCampaign.trim() || 'Storefront Visual Audit',
        caption: photoCaption.trim() || `${photoCategory} field capture`,
        category: photoCategory,
        imageUrl: uploadData.url,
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

  if (!isSignedIn) {
    return (
      <section className="max-w-5xl mx-auto px-6 py-16">
        <div className="bg-white border border-slate-200 rounded-xl p-10 text-center space-y-5">
          <div className="flex items-center justify-center gap-3 text-blue-800">
            <Camera className="w-7 h-7" aria-hidden="true" />
            <MapPin className="w-7 h-7" aria-hidden="true" />
          </div>
          <h1 className="text-2xl font-semibold text-slate-900">
            Sign in for Click Photo & Client Store Locations
          </h1>
          <p className="text-sm text-slate-600 max-w-lg mx-auto">
            Capture live storefront display photos using your device camera and pin verified
            client store locations on an interactive Google Map.
          </p>
          <button
            type="button"
            onClick={onSignIn}
            className="px-5 py-2.5 text-sm font-medium text-white bg-blue-800 rounded-lg hover:bg-blue-900 transition-colors"
          >
            Sign In with Google
          </button>
        </div>
      </section>
    );
  }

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
              onClick={() => setActiveTab('stores')}
              className={`inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                activeTab === 'stores'
                  ? 'bg-white text-slate-900 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <MapPin className="w-3.5 h-3.5" aria-hidden="true" />
              Store Locations ({clientStores.length})
            </button>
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
          {/* Map & Places API Search */}
          <div className="lg:col-span-8 space-y-5">
            {mapsApiKey ? (
              <APIProvider apiKey={mapsApiKey} language="en" region="IN">
                <StoreMapCanvas
                  stores={clientStores}
                  selectedStore={selectedStore}
                  pendingPlace={pendingPlace}
                  searchResults={searchResults}
                  onSelectStore={setSelectedStore}
                  onAddDiscoveredPlace={setPendingPlace}
                  onSearchResults={setSearchResults}
                />
              </APIProvider>
            ) : (
              <div className="h-[420px] rounded-xl border border-slate-200 bg-white flex flex-col items-center justify-center p-8 text-center space-y-2">
                <MapPin className="w-7 h-7 text-slate-400" aria-hidden="true" />
                <p className="text-sm font-medium text-slate-900">
                  Google Maps API key not configured
                </p>
                <p className="text-xs text-slate-500 max-w-md">
                  Enable Google Maps Platform in AI Studio settings to render interactive
                  client store pins and Places search.
                </p>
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
