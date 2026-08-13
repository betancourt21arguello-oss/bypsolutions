import { createContext, useContext, useState, ReactNode } from 'react';
import { supabase } from '../lib/supabase';

interface CampaignContextValue {
  campaignName: string | null;
  recruiterId: string | null;
  loading: boolean;
  setCampaign: (name: string) => Promise<void>;
  clearCampaign: () => void;
}

const CampaignContext = createContext<CampaignContextValue | null>(null);

export function CampaignProvider({ children }: { children: ReactNode }) {
  const [campaignName, setCampaignName] = useState<string | null>(null);
  const [recruiterId, setRecruiterId] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  const setCampaign = async (name: string) => {
    setLoading(true);
    const trimmed = name.trim();
    const { data, error } = await supabase!
      .from('recruiters')
      .select('id')
      .eq('full_name', trimmed)
      .single();

    if (data) {
      setRecruiterId(data.id);
      setCampaignName(trimmed);
    } else if (error?.code === 'PGRST116') {
      const newId = crypto.randomUUID();
      const { data: newRecruiter, error: insertError } = await supabase!
        .from('recruiters')
        .insert({ id: newId, full_name: trimmed, team_capacity: 20 })
        .select('id')
        .single();
      if (newRecruiter) {
        setRecruiterId(newRecruiter.id);
        setCampaignName(trimmed);
      } else if (insertError) {
        throw insertError;
      }
    } else if (error) {
      throw error;
    }
    setLoading(false);
  };

  const clearCampaign = () => {
    setCampaignName(null);
    setRecruiterId(null);
  };

  return (
    <CampaignContext.Provider value={{ campaignName, recruiterId, loading, setCampaign, clearCampaign }}>
      {children}
    </CampaignContext.Provider>
  );
}

export function useCampaign() {
  const ctx = useContext(CampaignContext);
  if (!ctx) throw new Error('useCampaign must be used within CampaignProvider');
  return ctx;
}
