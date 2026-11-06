import { HashRouter, Routes, Route } from 'react-router-dom';
import Layout from './components/Layout';
import Home from './pages/Home';
import AppManual from './pages/AppManual';
import HogaresProtocol from './pages/HogaresProtocol';
import EmpresasProtocol from './pages/EmpresasProtocol';
import SectorDetail from './pages/SectorDetail';
import Troubleshooting from './pages/Troubleshooting';
import FAQ from './pages/FAQ';
import Calculator from './pages/Calculator';
import Checklist from './pages/Checklist';

export default function App() {
  return (
    <HashRouter>
      <Routes>
        <Route element={<Layout />}>
          <Route path="/" element={<Home />} />
          <Route path="/manual" element={<AppManual />} />
          <Route path="/hogares" element={<HogaresProtocol />} />
          <Route path="/empresas" element={<EmpresasProtocol />} />
          <Route path="/sector/:id" element={<SectorDetail />} />
          <Route path="/problemas" element={<Troubleshooting />} />
          <Route path="/faq" element={<FAQ />} />
          <Route path="/calculadora" element={<Calculator />} />
          <Route path="/checklist" element={<Checklist />} />
        </Route>
      </Routes>
    </HashRouter>
  );
}
