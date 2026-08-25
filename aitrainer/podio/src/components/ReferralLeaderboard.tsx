import { ReferralStat, Recruit } from "../types";
import { Trophy, Users, DollarSign, CheckCircle, Clock, MapPin } from "lucide-react";

interface Props {
  referralStats: ReferralStat[];
  allRecruits: Recruit[];
}

export default function ReferralLeaderboard({ referralStats, allRecruits }: Props) {
  const totalRecruits = allRecruits.length;
  const totalReferrals = referralStats.reduce((sum, s) => sum + s.totalReferidos, 0);
  const totalBonusPaid = referralStats.reduce((sum, s) => sum + s.bonusTotal, 0);
  const totalBonusPotential = referralStats.reduce((sum, s) => sum + s.bonusPotential, 0);

  return (
    <div className="space-y-4">
      {/* Header Stats */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <div className="p-2.5 bg-gradient-to-br from-blue-100 to-indigo-100 border border-blue-200 rounded-xl text-blue-600">
            <Users className="w-5 h-5" />
          </div>
          <div>
            <h3 className="text-[15px] font-bold tracking-tight text-slate-800">Tabla de Referidos Gamificada</h3>
            <p className="text-[11px] text-slate-500">Quien tiene más referidos del equipo • Bonus $20 por referido con 100h+</p>
          </div>
        </div>
        <div className="flex flex-wrap gap-2">
          <div className="px-3 py-1.5 rounded-full bg-white border border-slate-200 text-[11px] font-medium text-slate-600 shadow-sm">
            <span className="font-bold text-slate-800">{totalRecruits}</span> recruits totales
          </div>
          <div className="px-3 py-1.5 rounded-full bg-blue-50 border border-blue-200 text-[11px] font-medium text-blue-700">
            <span className="font-bold">{totalReferrals}</span> referidos vinculados
          </div>
          <div className="px-3 py-1.5 rounded-full bg-emerald-50 border border-emerald-200 text-[11px] font-bold text-emerald-700">
            ${totalBonusPaid} pagados / ${totalBonusPotential} potencial
          </div>
        </div>
      </div>

      {/* Top Referrers Grid */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        {referralStats.slice(0, 3).map((stat, idx) => {
          const isFirst = idx === 0;
          return (
            <div key={stat.referrerId} className={`relative overflow-hidden rounded-[20px] border-2 p-5 bg-white transition-all hover:scale-[1.02] ${isFirst ? "border-amber-200 shadow-[0_12px_40px_-12px_rgba(251,191,36,0.35)]" : "border-slate-200 shadow-sm"}`}>
              <div className="absolute top-0 right-0 w-20 h-20 rounded-full bg-blue-50 blur-2xl" />
              <div className="relative z-10">
                <div className="flex items-center justify-between mb-3">
                  <span className={`text-[10px] font-bold px-2.5 py-1 rounded-full border ${isFirst ? "bg-amber-100 border-amber-200 text-amber-800" : "bg-slate-100 border-slate-200 text-slate-600"}`}>
                    {idx === 0 ? "🥇 Líder Referidos" : idx === 1 ? "🥈 Segundo" : "🥉 Tercero"}
                  </span>
                  <span className="text-[11px] font-mono text-slate-500">{stat.totalReferidos} referidos</span>
                </div>

                <div className="flex items-center gap-3 mb-3">
                  <div className={`w-12 h-12 rounded-xl flex items-center justify-center font-bold text-sm border-2 ${isFirst ? "bg-gradient-to-br from-amber-200 to-yellow-400 border-amber-200 text-amber-900" : "bg-slate-100 border-slate-200 text-slate-700"}`}>
                    {stat.referrerName.substring(0, 2).toUpperCase()}
                  </div>
                  <div>
                    <div className="font-bold text-slate-800 text-[13px] leading-tight">{stat.referrerName}</div>
                    <div className="text-[10px] text-slate-500 font-mono mt-0.5">ID: {stat.referrerId.slice(0, 8)}...</div>
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-2">
                  <div className="bg-slate-50 border border-slate-100 rounded-xl p-2.5 text-center">
                    <div className="text-[10px] text-slate-500 uppercase font-bold tracking-wider">Calificados</div>
                    <div className="text-[14px] font-black text-emerald-600 flex items-center justify-center gap-1 mt-0.5">
                      <CheckCircle className="w-3.5 h-3.5" /> {stat.referidosCalificados}/{stat.totalReferidos}
                    </div>
                    <div className="text-[9px] text-slate-500 mt-0.5">≥100h</div>
                  </div>
                  <div className="bg-emerald-50 border border-emerald-100 rounded-xl p-2.5 text-center">
                    <div className="text-[10px] text-emerald-700 uppercase font-bold tracking-wider">Bonus</div>
                    <div className="text-[14px] font-black text-emerald-700 mt-0.5">${stat.bonusTotal}</div>
                    <div className="text-[9px] text-emerald-600 mt-0.5">${stat.bonusPotential} potencial</div>
                  </div>
                </div>

                <div className="mt-3 pt-3 border-t border-slate-100">
                  <div className="text-[10px] font-bold text-slate-500 uppercase tracking-wider mb-1.5">Referidos recientes</div>
                  <div className="space-y-1 max-h-[72px] overflow-y-auto">
                    {stat.referidos.slice(0, 3).map(r => (
                      <div key={r.id} className="flex items-center justify-between text-[11px] bg-slate-50 rounded-lg px-2.5 py-1 border border-slate-100">
                        <span className="font-medium text-slate-700 truncate max-w-[120px]">{r.full_name}</span>
                        <span className={`text-[10px] font-bold px-1.5 py-0.5 rounded ${ (r.horas_aprobadas_mock||0) >=100 ? "bg-emerald-100 text-emerald-700" : "bg-slate-200 text-slate-600"}`}>{r.horas_aprobadas_mock?.toFixed(0)}h</span>
                      </div>
                    ))}
                  </div>
                </div>
              </div>
            </div>
          );
        })}
      </div>

      {/* Full Table */}
      <div className="rounded-[20px] border border-slate-200 bg-white overflow-hidden shadow-sm">
        <div className="p-4 border-b border-slate-100 flex items-center justify-between bg-gradient-to-r from-blue-50/50 to-indigo-50/30">
          <h4 className="text-[13px] font-bold text-slate-800 flex items-center gap-2">
            <Trophy className="w-4 h-4 text-blue-500" /> Ranking Completo de Referidores
          </h4>
          <span className="text-[11px] text-slate-500">{referralStats.length} referidores activos</span>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left">
            <thead>
              <tr className="border-b border-slate-100 bg-slate-50/50 text-[10px] font-bold text-slate-500 uppercase tracking-wider">
                <th className="py-3 px-4 w-12 text-center">Rank</th>
                <th className="py-3 px-4">Referidor</th>
                <th className="py-3 px-4 text-center">Total Referidos</th>
                <th className="py-3 px-4 text-center">Calificados ≥100h</th>
                <th className="py-3 px-4 text-right">Bonus Pagado</th>
                <th className="py-3 px-4 text-right">Potencial</th>
                <th className="py-3 px-4">Detalle</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {referralStats.map((stat, idx) => (
                <tr key={stat.referrerId} className="hover:bg-blue-50/30 transition-colors">
                  <td className="py-3 px-4 text-center">
                    {idx === 0 ? <span className="w-6 h-6 rounded-full bg-amber-100 border border-amber-200 text-amber-700 flex items-center justify-center text-xs font-bold mx-auto">🥇</span> : idx === 1 ? <span className="w-6 h-6 rounded-full bg-slate-100 border border-slate-200 text-slate-600 flex items-center justify-center text-xs font-bold mx-auto">🥈</span> : idx === 2 ? <span className="w-6 h-6 rounded-full bg-orange-100 border border-orange-200 text-orange-700 flex items-center justify-center text-xs font-bold mx-auto">🥉</span> : <span className="text-[11px] font-mono text-slate-500 font-bold">#{idx+1}</span>}
                  </td>
                  <td className="py-3 px-4">
                    <div className="flex items-center gap-2">
                      <div className="w-8 h-8 rounded-lg bg-blue-50 border border-blue-100 flex items-center justify-center font-bold text-[11px] text-blue-700">{stat.referrerName.substring(0,2).toUpperCase()}</div>
                      <div>
                        <div className="text-[12px] font-semibold text-slate-800">{stat.referrerName}</div>
                        <div className="text-[10px] text-slate-500 font-mono">{stat.referrerId.slice(0,8)}...</div>
                      </div>
                    </div>
                  </td>
                  <td className="py-3 px-4 text-center"><span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-slate-100 border border-slate-200 text-[11px] font-bold text-slate-700"><Users className="w-3 h-3" /> {stat.totalReferidos}</span></td>
                  <td className="py-3 px-4 text-center"><span className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-full border text-[11px] font-bold ${stat.referidosCalificados>0 ? "bg-emerald-50 border-emerald-200 text-emerald-700" : "bg-slate-50 border-slate-200 text-slate-500"}`}><CheckCircle className="w-3 h-3" /> {stat.referidosCalificados}</span></td>
                  <td className="py-3 px-4 text-right"><span className="text-[13px] font-black text-emerald-600">${stat.bonusTotal}</span></td>
                  <td className="py-3 px-4 text-right"><span className="text-[12px] font-bold text-slate-500">${stat.bonusPotential}</span></td>
                  <td className="py-3 px-4">
                    <div className="flex flex-wrap gap-1 max-w-[200px]">
                      {stat.referidos.slice(0,3).map(r => (
                        <span key={r.id} className="text-[9px] px-1.5 py-0.5 rounded bg-blue-50 border border-blue-100 text-blue-700 truncate max-w-[70px]">{r.full_name.split(' ')[0]}</span>
                      ))}
                      {stat.referidos.length>3 && <span className="text-[9px] text-slate-400">+{stat.referidos.length-3}</span>}
                    </div>
                  </td>
                </tr>
              ))}
              {referralStats.length===0 && (
                <tr><td colSpan={7} className="py-12 text-center text-slate-400 text-xs italic">No se encontraron referidos vinculados entre recruits. Agrega refer_id en Supabase para ver el ranking.</td></tr>
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Explanation Card */}
      <div className="rounded-[16px] border border-blue-100 bg-gradient-to-br from-blue-50 to-indigo-50 p-4 flex gap-3">
        <div className="p-2 bg-white border border-blue-100 rounded-xl text-blue-600 h-fit"><DollarSign className="w-4 h-4" /></div>
        <div>
          <h5 className="text-[12px] font-bold text-blue-800">¿Cómo funciona el bonus por referidos?</h5>
          <p className="text-[11px] text-slate-600 leading-relaxed mt-1">
            Cada vez que un <strong>recruit referido</strong> alcanza <strong>100 horas aprobadas</strong>, el referidor (quien aparece en <code className="bg-white px-1 py-0.5 rounded border border-blue-100 text-blue-700 font-mono text-[10px]">refer_id</code>) recibe un bono de <strong>$20 USD</strong>. 
            El sistema compara <code className="bg-white px-1 py-0.5 rounded border border-blue-100 text-blue-700 font-mono text-[10px]">refer_id</code> con <code className="bg-white px-1 py-0.5 rounded border border-blue-100 text-blue-700 font-mono text-[10px]">id</code> de la tabla <code className="bg-white px-1 py-0.5 rounded border border-blue-100 text-blue-700 font-mono text-[10px]">recruits</code>. 
            En modo demo, las horas son simuladas para mostrar el potencial de ingresos.
          </p>
          <div className="mt-2 flex flex-wrap gap-2 text-[10px]">
            <span className="flex items-center gap-1 bg-white border border-blue-100 rounded-full px-2.5 py-1 text-slate-600"><Clock className="w-3 h-3 text-blue-500" /> 100h = $20 bonus</span>
            <span className="flex items-center gap-1 bg-white border border-blue-100 rounded-full px-2.5 py-1 text-slate-600"><MapPin className="w-3 h-3 text-blue-500" /> Datos reales desde Supabase tabla recruits</span>
          </div>
        </div>
      </div>
    </div>
  );
}
