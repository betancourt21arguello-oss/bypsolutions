import { useState, useEffect, useMemo, useCallback } from 'react';
import { MapPin, Calendar, Phone, User, CheckCircle, Loader2, ArrowLeft } from 'lucide-react';
import { VENEZUELA } from '../../data/venezuela.ts';
import { ZOOM_OFFICES } from '../../data/zoomOffices.ts';
import { updateRecruitPersonalData, RecruitPersonalData } from '../../lib/supabaseClient.ts';

interface Props {
  recruitId: string;
  cedula: string;
  nacionalidad: 'V' | 'E';
  email: string;
  prefillData?: { fullName?: string; estado?: string; municipio?: string; parroquia?: string };
  onComplete: (recruitId: string) => void;
  onError: (msg: string) => void;
  onBack: () => void;
}

export default function Step2PersonalData({
  recruitId,
  cedula,
  nacionalidad,
  email,
  prefillData,
  onComplete,
  onError: _onError,
  onBack,
}: Props) {
  const [form, setForm] = useState({
    full_name: prefillData?.fullName || '',
    birth_date: '',
    adult_confirmed: false,
    address: '',
    estado: prefillData?.estado || '',
    municipio: prefillData?.municipio || '',
    parroquia: prefillData?.parroquia || '',
    zoom_office: '',
    environment_type: 'domestic' as 'domestic' | 'commercial',
    business_name: '',
    whatsapp: '',
    empowerlink_consent_accepted: false,
    empowerlink_commitment_accepted: false,
    empowerlink_consent_version: 'cookies-v4-a1',
  });

  const [deviceData, setDeviceData] = useState({
    device_brand: '',
    detected_device_model: '',
    device_platform: '',
    device_detection_source: '',
    device_verification: '',
    phone_model: '',
    ip_address: '',
    user_agent: navigator.userAgent,
  });

  const [isSubmitting, setIsSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [zoomOfficeSearch, setZoomOfficeSearch] = useState('');
  const [showZoomOfficeOptions, setShowZoomOfficeOptions] = useState(false);
  const [zoomOfficeMode, setZoomOfficeMode] = useState<'write' | 'select'>('write');

  useEffect(() => {
    fetch('https://api.ipify.org?format=json')
      .then(r => r.json())
      .then(d => setDeviceData(prev => ({ ...prev, ip_address: d.ip || '' })))
      .catch(() => {});
  }, []);

  const selectedEstado = useMemo(() => VENEZUELA.find(e => e.nombre === form.estado), [form.estado]);
  const selectedMunicipio = useMemo(() => selectedEstado?.municipios.find(m => m.nombre === form.municipio), [selectedEstado, form.municipio]);

  const filteredZoomOffices = useMemo(() => {
    if (!form.estado) return ZOOM_OFFICES;
    return ZOOM_OFFICES.filter(o => o.estado === form.estado);
  }, [form.estado]);

  const searchedZoomOffices = useMemo(() =>
    filteredZoomOffices.filter(o => o.nombre.toLowerCase().includes(zoomOfficeSearch.toLowerCase())),
    [filteredZoomOffices, zoomOfficeSearch]
  );

  const validate = useCallback((): boolean => {
    if (form.full_name.trim().split(/\s+/).filter(Boolean).length < 2) {
      setError('Ingrese su nombre y al menos un apellido');
      return false;
    }
    if (!form.birth_date) {
      setError('Seleccione su fecha de nacimiento');
      return false;
    }
    if (!form.adult_confirmed) {
      setError('Debe confirmar que tiene 18 años o más');
      return false;
    }
    if (!form.address.trim()) {
      setError('Ingrese la dirección de entrega');
      return false;
    }
    if (!form.estado) {
      setError('Seleccione su estado');
      return false;
    }
    if (!form.municipio) {
      setError('Seleccione su municipio');
      return false;
    }
    if (!form.parroquia) {
      setError('Seleccione su parroquia');
      return false;
    }
    if (!form.zoom_office) {
      setError('Seleccione su oficina de retiro ZOOM');
      return false;
    }
    if (!form.whatsapp.trim() || !form.whatsapp.startsWith('+58')) {
      setError('El teléfono debe comenzar con +58');
      return false;
    }
    if (!form.empowerlink_consent_accepted) {
      setError('Acepte la política de tratamiento de datos');
      return false;
    }
    if (!form.empowerlink_commitment_accepted) {
      setError('Confirme el compromiso de grabación');
      return false;
    }
    return true;
  }, [form]);

  const handleSubmit = useCallback(async () => {
    if (!validate()) return;

    setIsSubmitting(true);
    setError(null);

    try {
      await updateRecruitPersonalData(recruitId, {
        ...form,
        ...deviceData,
      } as RecruitPersonalData);

      onComplete(recruitId);
    } catch (err: any) {
      setError(err.message || 'Error al guardar los datos');
    } finally {
      setIsSubmitting(false);
    }
  }, [form, deviceData, recruitId, validate, onComplete]);

  const cedulaDisplay = `${nacionalidad}-${cedula}`;

  return (
    <div className='glass rounded-2xl p-6 fade-in max-w-xl mx-auto'>
      <button onClick={onBack} className='btn-ghost text-sm mb-4'>
        <ArrowLeft className='w-4 h-4' /> Volver
      </button>

      <div className='text-center mb-6'>
        <div className='w-16 h-16 rounded-2xl bg-white/10 flex items-center justify-center mx-auto mb-4'>
          <User className='w-8 h-8 text-rose-400' />
        </div>
        <h2 className='text-2xl font-bold'>Datos Personales</h2>
        <p className='text-slate-400 mt-1'>Complete su información para el registro</p>
      </div>

      <div className='mb-6 p-4 rounded-xl bg-white/5 border border-slate-700/50'>
        <label className='field-label'>Cédula de Identidad</label>
        <div className='flex items-center gap-3'>
          <span className='font-mono text-lg font-semibold bg-white/10 px-4 py-2 rounded-lg flex-1 text-center'>
            {cedulaDisplay}
          </span>
          <CheckCircle className='w-5 h-5 text-green-400' />
        </div>
        <p className='text-xs text-slate-500 mt-2'>Este dato no se puede modificar</p>
      </div>

      <div className='space-y-4'>
        <div>
          <label className='field-label'>Nombre completo</label>
          <div className='field-input-wrap'>
            <input
              type='text'
              value={form.full_name}
              onChange={(e) => setForm(f => ({ ...f, full_name: e.target.value }))}
              placeholder='María Rodríguez Pérez'
              className='field-input'
              autoComplete='name'
            />
            <User className='field-icon' />
          </div>
        </div>

        <div className='grid gap-4 sm:grid-cols-2'>
          <div>
            <label className='field-label'>Fecha de nacimiento</label>
            <div className='field-input-wrap'>
              <input
                type='date'
                value={form.birth_date}
                onChange={(e) => setForm(f => ({ ...f, birth_date: e.target.value }))}
                className='field-input'
                max={new Date(Date.now() - 18 * 365 * 24 * 60 * 60 * 1000).toISOString().split('T')[0]}
              />
              <Calendar className='field-icon' />
            </div>
          </div>
          <div className='flex items-center'>
            <label className='flex items-start gap-3 text-sm cursor-pointer w-full'>
              <input
                type='checkbox'
                checked={form.adult_confirmed}
                onChange={(e) => setForm(f => ({ ...f, adult_confirmed: e.target.checked }))}
                className='mt-1 h-4 w-4 accent-rose-500'
              />
              <span className='text-slate-300'>Confirmo que tengo 18 años o más</span>
            </label>
          </div>
        </div>

        <div>
          <label className='field-label'>Dirección de entrega</label>
          <div className='field-input-wrap'>
            <input
              type='text'
              value={form.address}
              onChange={(e) => setForm(f => ({ ...f, address: e.target.value }))}
              placeholder='Calle, número, apartamento o referencia'
              className='field-input'
            />
            <MapPin className='field-icon' />
          </div>
        </div>

        <div className='space-y-4'>
          <label className='field-label'>Ubicación</label>

          <select
            value={form.estado}
            onChange={(e) => setForm(f => ({ ...f, estado: e.target.value, municipio: '', parroquia: '' }))}
            className='field-input'
          >
            <option value=''>Seleccione su estado</option>
            {VENEZUELA.map(e => (
              <option key={e.nombre} value={e.nombre}>{e.nombre}</option>
            ))}
          </select>

          <select
            value={form.municipio}
            onChange={(e) => setForm(f => ({ ...f, municipio: e.target.value, parroquia: '' }))}
            disabled={!form.estado}
            className='field-input'
          >
            <option value=''>Seleccione su municipio</option>
            {selectedEstado?.municipios.map(m => (
              <option key={m.nombre} value={m.nombre}>{m.nombre}</option>
            ))}
          </select>

          <select
            value={form.parroquia}
            onChange={(e) => setForm(f => ({ ...f, parroquia: e.target.value }))}
            disabled={!form.municipio}
            className='field-input'
          >
            <option value=''>Seleccione su parroquia</option>
            {selectedMunicipio?.parroquias.map(p => (
              <option key={p.nombre} value={p.nombre}>{p.nombre}</option>
            ))}
          </select>
        </div>

        <div>
          <label className='field-label'>Teléfono de contacto</label>
          <div className='field-input-wrap'>
            <input
              type='tel'
              value={form.whatsapp}
              onChange={(e) => setForm(f => ({ ...f, whatsapp: e.target.value }))}
              placeholder='+58 414 555 1234'
              className='field-input'
            />
            <Phone className='field-icon' />
          </div>
        </div>

        <div>
          <label className='field-label'>Oficina de retiro ZOOM</label>
          <p className='text-xs text-slate-500 mb-2'>Indique dónde retirará su equipo de grabación</p>

          <div className='grid grid-cols-2 gap-3 mb-3'>
            <button
              type='button'
              onClick={() => { setZoomOfficeMode('write'); setForm(f => ({ ...f, zoom_office: '' })); }}
              className='card-select text-center py-3 text-sm font-semibold'
            >
              ?? Escribir
            </button>
            <button
              type='button'
              onClick={() => { setZoomOfficeMode('select'); setForm(f => ({ ...f, zoom_office: '' })); }}
              className='card-select text-center py-3 text-sm font-semibold'
            >
              ?? Seleccionar
            </button>
          </div>

          {zoomOfficeMode === 'write' ? (
            <div className='relative'>
              <div className='field-input-wrap'>
                <input
                  type='text'
                  value={zoomOfficeSearch}
                  onChange={(e) => {
                    setZoomOfficeSearch(e.target.value);
                    setShowZoomOfficeOptions(true);
                  }}
                  onFocus={() => setShowZoomOfficeOptions(true)}
                  placeholder='Escriba la oficina ZOOM...'
                  className='field-input'
                />
                <MapPin className='field-icon' />
              </div>
              {showZoomOfficeOptions && zoomOfficeSearch && searchedZoomOffices.length > 0 && (
                <div className='absolute z-10 mt-1 w-full bg-slate-900 border border-slate-700 rounded-xl shadow-lg overflow-hidden max-h-60 overflow-y-auto'>
                  {searchedZoomOffices.map((o, i) => (
                    <button
                       key={`${o.nombre}-${i}`}
                      type='button'
                      onClick={() => {
                        setForm(f => ({ ...f, zoom_office: o.nombre }));
                        setZoomOfficeSearch('');
                        setShowZoomOfficeOptions(false);
                      }}
                      className='w-full px-4 py-3 text-left hover:bg-slate-800 text-sm border-t border-slate-700'
                    >
                      <p className='font-medium'>{o.nombre}</p>
                      <p className='text-xs text-slate-400'>{o.ciudad}, {o.estado}</p>
                    </button>
                  ))}
                </div>
              )}
            </div>
          ) : (
            <select
              value={form.zoom_office}
              onChange={(e) => setForm(f => ({ ...f, zoom_office: e.target.value }))}
              className='field-input'
            >
              <option value=''>Seleccione su oficina ZOOM</option>
              {filteredZoomOffices.map((o, i) => (
                <option key={`${o.nombre}-${i}`} value={o.nombre}>
                  {o.nombre} — {o.ciudad}, {o.estado}
                </option>
              ))}
            </select>
          )}

          {form.zoom_office && (
            <div className='mt-3 p-3 rounded-xl text-xs bg-rose-400/10 border border-rose-400/20'>
              {(() => {
                const office = filteredZoomOffices.find(o => o.nombre === form.zoom_office);
                if (!office) return null;
                return (
                  <>
                    <p className='font-semibold'>{office.nombre}</p>
                    <p className='text-slate-400'>{office.direccion}</p>
                    <p className='text-slate-400'>{office.ciudad}, {office.estado}</p>
                    <p className='text-slate-400'>?? {office.telefono}</p>
                  </>
                );
              })()}
            </div>
          )}
        </div>

        <div className='space-y-3 pt-4 border-t border-slate-700/50'>
          <label className='flex items-start gap-3 text-sm'>
            <input
              type='checkbox'
              checked={form.empowerlink_commitment_accepted}
              onChange={(e) => setForm(f => ({ ...f, empowerlink_commitment_accepted: e.target.checked }))}
              className='mt-1 h-4 w-4 accent-rose-500'
            />
            <span>Confirmo que puedo cumplir el compromiso mínimo de 100 horas mensuales de grabación.</span>
          </label>
          <label className='flex items-start gap-3 text-sm'>
            <input
              type='checkbox'
              checked={form.empowerlink_consent_accepted}
              onChange={(e) => setForm(f => ({ ...f, empowerlink_consent_accepted: e.target.checked }))}
              className='mt-1 h-4 w-4 accent-rose-500'
            />
            <span>Acepto la Política de Tratamiento de Datos y autorizo el contacto por WhatsApp para coordinar mi participación.</span>
          </label>
        </div>

        <div className='mt-6 pt-4 border-t border-slate-700/50'>
          <h3 className='text-sm font-bold mb-2'>Confirma tus datos</h3>
          <div className='space-y-1 text-sm'>
            <p><span className='font-semibold'>Nombre:</span> {form.full_name}</p>
            <p><span className='font-semibold'>Cédula:</span> {cedulaDisplay}</p>
            <p><span className='font-semibold'>Teléfono:</span> {form.whatsapp || '-'}</p>
            <p><span className='font-semibold'>Ubicación:</span> {form.parroquia}, {form.municipio}, {form.estado}</p>
            <p><span className='font-semibold'>Correo:</span> {email}</p>
            <p><span className='font-semibold'>Dirección:</span> {form.address || '-'}</p>
            <p><span className='font-semibold'>Entorno:</span> Residencial</p>
            <p><span className='font-semibold'>Oficina ZOOM:</span> {form.zoom_office || '-'}</p>
          </div>
        </div>

        {error && (
          <div className='p-4 rounded-xl text-sm bg-rose-500/10 border border-rose-500/30 text-rose-300' role='alert'>
            {error}
          </div>
        )}

        <button
          onClick={handleSubmit}
          disabled={isSubmitting}
          className='btn-primary w-full'
        >
          {isSubmitting ? (
            <>
              <Loader2 className='w-5 h-5 animate-spin' />
              Guardando...
            </>
          ) : (
            <>
              Continuar <ArrowLeft className='w-4 h-4 rotate-180' />
            </>
          )}
        </button>
      </div>
    </div>
  );
}
