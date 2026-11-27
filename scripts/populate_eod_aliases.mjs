#!/usr/bin/env node
// Parse EmpowerLink roster data and populate eod_agent_aliases
// Run: node scripts/populate_eod_aliases.mjs

import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

// The raw data pasted from the UI
const rawData = `Adhara Alejandra Carmona Quintero	Su empresa: Adhara carmona	adharacarmona0@gmail.com	Correo de registro	No se sube
no ha completado sus pasos
Albany Acosta	Su gente directa	albany.acosta@empowerlinkbpo.net	Buzón EmpowerLink	Subido
enviado 09 de sept de 2026 · 1 intento
Albany Acosta	Su gente directa	albanyd0907@gmail.com	Correo de registro	Subido
enviado 16 de oct de 2026 · 1 intento
Alejandra Valentina Rojas Cumana	Su gente directa	alejandra.valentina@empowerlinkbpo.net	Buzón EmpowerLink	Subido
enviado 10 de sept de 2026 · 1 intento
Alejandra Valentina Rojas Cumana	Su gente directa	alejandracvalentina@hotmail.com	Correo de registro	Subido
enviado 16 de oct de 2026 · 1 intento
Alejandro Davila	Su empresa: alejandro barber	alejandro.davila@empowerlinkbpo.net	Buzón EmpowerLink	Subido
enviado 12 de sept de 2026 · 1 intento
Alejandro Davila	Su empresa: alejandro barber	asesor011@bypsolutionsbpo.com	Correo de registro	Subido
enviado 16 de oct de 2026 · 1 intento
Alejandro Eduardo Davila Gutiérrez	Su empresa: alejandro barber	alejandro.eduardo@empowerlinkbpo.net	Buzón EmpowerLink	Subido
enviado 15 de oct de 2026 · 1 intento
Alejandro Eduardo Davila Gutiérrez	Su empresa: alejandro barber	alejandrobarber500@gmail.com	Correo de registro	Subido
enviado 16 de oct de 2026 · 1 intento
Alejandro Eduardo Davila Gutiérrez	Su empresa: alejandro barber	alejandro.barber@bypsolutionsbpo.com	Relacionado	Subido
enviado 28 de oct de 2026 · 1 intento
Alejandro Jose Leon Rivas	Su gente directa	alejandroleon230983@gmail.com	Correo de registro	No se sube
no ha completado sus pasos
Alvaro Sepulveda	Su empresa: Inversiones Telotengo CA	alvaro.sepulveda@empowerlinkbpo.net	Buzón EmpowerLink	Subido
enviado 15 de oct de 2026 · 1 intento
Alvaro Sepulveda	Su empresa: Inversiones Telotengo CA	peroljack@gmail.com	Correo de registro	Subido
enviado 16 de oct de 2026 · 1 intento
Ana Cristina Izquierdo Gomez	Su gente directa	licenciadaizquierdo@gmail.com	Correo de registro	No se sube
no ha completado sus pasos
Ana Izquierdo	Su gente directa	ana.izquierdo@empowerlinkbpo.net	Buzón EmpowerLink	Subido
enviado 06 de oct de 2026 · 1 intento
Ana Izquierdo	Su gente directa	licenciadaizquierdo@hotmail.com	Correo de registro	Subido
enviado 16 de oct de 2026 · 1 intento
Anastasia De La Rosa	Su gente directa	anastasia.de@empowerlinkbpo.net	Buzón EmpowerLink	Subido
enviado 30 de sept de 2026 · 1 intento
Anastasia De La Rosa	Su gente directa	anastasiadelarosa2711@hotmail.com	Correo de registro	Subido
enviado 16 de oct de 2026 · 1 intento
Anixela C Quinones G	Su gente directa	anixela19@gmail.com	Correo de registro	Subido
enviado 16 de oct de 2026 · 1 intento
Ann Macchi	Su gente directa	isaacmacchi@gmail.com	Correo de registro	Subido
enviado 16 de oct de 2026 · 1 intento
Antonio Manuel Rojas	Su gente directa	antonio.manuel@empowerlinkbpo.net	Buzón EmpowerLink	Subido
enviado 01 de oct de 2026 · 1 intento
Antonio Manuel Rojas	Su gente directa	monkeyrattlehead@gmail.com	Correo de registro	Subido
enviado 16 de oct de 2026 · 1 intento
Anyelina Valentina De Sousa Eduardo	Su gente directa	anyelina.ds2204@gmail.com	Correo de registro	Subido
enviado 16 de oct de 2026 · 1 intento
Arianna Jose Suarez Silva	Su gente directa	arianna.jose@empowerlinkbpo.net	Buzón EmpowerLink	Subido
enviado 10 de sept de 2026 · 1 intento
Arianna Jose Suarez Silva	Su gente directa	ariannasuarez2711@gmail.com	Correo de registro	Subido
enviado 16 de oct de 2026 · 1 intento
Armando Jose Ferrer González	Su empresa: MecaGarage	armando.jose@empowerlinkbpo.net	Buzón EmpowerLink	Subido
enviado 22 de nov de 2026 · 1 intento
Armando Jose Ferrer González	Su empresa: MecaGarage	ajferrer1993@gmail.com	Correo de registro	Subido
enviado 22 de nov de 2026 · 1 intento
Asesor Comercial 001	Su empresa: +58Cars	asesor.comercial@empowerlinkbpo.net	Buzón EmpowerLink	Subido
enviado 09 de sept de 2026 · 1 intento
Asesor Comercial 001	Su empresa: +58Cars	asesor001@bypsolutionsbpo.com	Correo de registro	Subido
enviado 16 de oct de 2026 · 1 intento
Asesor Comercial 002	Su empresa: +58Cars	asesor.comercial2@empowerlinkbpo.net	Buzón EmpowerLink	Subido
enviado 09 de sept de 2026 · 1 intento
Asesor Comercial 002	Su empresa: +58Cars	asesor002@bypsolutionsbpo.com	Correo de registro	Subido
enviado 16 de oct de 2026 · 1 intento
Asesor Comercial 003	Su empresa: ByP Solutions BPO	asesor.comercial3@empowerlinkbpo.net	Buzón EmpowerLink	Subido
enviado 09 de sept de 2026 · 1 intento
Asesor Comercial 003	Su empresa: ByP Solutions BPO	asesor003@bypsolutionsbpo.com	Correo de registro	Subido
enviado 16 de oct de 2026 · 1 intento
Asesor Comercial 003	Su empresa: ByP Solutions BPO	asesor.comercial3@empowerlinkbpo.com	Relacionado	Subido
enviado 16 de oct de 2026 · 1 intento
Asesor Comercial 004	Su empresa: ByP Solutions BPO	asesor.comercial4@empowerlinkbpo.net	Buzón EmpowerLink	Subido
enviado 09 de sept de 2026 · 1 intento
Asesor Comercial 004	Su empresa: ByP Solutions BPO	asesor004@bypsolutionsbpo.com	Correo de registro	Subido
enviado 16 de oct de 2026 · 1 intento
Asesor Comercial 004	Su empresa: ByP Solutions BPO	asesor.comercial4@empowerlinkbpo.com	Relacionado	Subido
enviado 16 de oct de 2026 · 1 intento
Asesor Comercial 004	Su empresa: ByP Solutions BPO	asesor.comercial4@empowerlinkbpo.net	Relacionado	Subido
enviado 16 de oct de 2026 · 1 intento
Asesor Comercial 005	Su empresa: ByP Solutions BPO	asesor.comercial5@empowerlinkbpo.net	Buzón EmpowerLink	Subido
enviado 09 de sept de 2026 · 1 intento
Asesor Comercial 005	Su empresa: ByP Solutions BPO	asesor005@bypsolutionsbpo.com	Correo de registro	Subido
enviado 16 de oct de 2026 · 1 intento
Asesor Comercial 005	Su empresa: ByP Solutions BPO	asesor.comercial5@empowerlinkbpo.com	Relacionado	Subido
enviado 16 de oct de 2026 · 1 intento
Asesor Comercial 006	Su empresa: ByP Solutions BPO	asesor.comercial6@empowerlinkbpo.net	Buzón EmpowerLink	Subido
enviado 09 de sept de 2026 · 1 intento
Asesor Comercial 006	Su empresa: ByP Solutions BPO	asesor006@bypsolutionsbpo.com	Correo de registro	Subido
enviado 16 de oct de 2026 · 1 intento
Asesor Comercial 006	Su empresa: ByP Solutions BPO	asesor.comercial6@empowerlink.net	Relacionado	Subido
enviado 16 de oct de 2026 · 1 intento
Asesor Comercial 007	Su empresa: ByP Solutions BPO	asesor.comercial007@empowerlinkbpo.net	Buzón EmpowerLink	Subido
enviado 09 de sept de 2026 · 1 intento
Asesor Comercial 007	Su empresa: ByP Solutions BPO	asesor007@bypsolutionsbpo.com	Correo de registro	Subido
enviado 16 de oct de 2026 · 1 intento
Asesor Comercial 007	Su empresa: ByP Solutions BPO	asesor.comercial7@empowerlinkbpo.com	Relacionado	Subido
enviado 16 de oct de 2026 · 1 intento
Asesor Comercial 007	Su empresa: ByP Solutions BPO	asesor.comercial7@empowerlinkbpo.net	Relacionado	Subido
enviado 16 de oct de 2026 · 1 intento
Asesor Comercial 008	Su empresa: ByP Solutions BPO	asesor.comercial008@empowerlinkbpo.net	Buzón EmpowerLink	Subido
enviado 09 de sept de 2026 · 1 intento
Asesor Comercial 008	Su empresa: ByP Solutions BPO	asesor008@bypsolutionsbpo.com	Correo de registro	Subido
enviado 16 de oct de 2026 · 1 intento
Asesor Comercial 008	Su empresa: ByP Solutions BPO	asesor.comercial8@empowerlinkbpo.com	Relacionado	Subido
enviado 16 de oct de 2026 · 1 intento
Asesor Comercial 008	Su empresa: ByP Solutions BPO	asesor.comercial8@empowerlinkbpo.net	Relacionado	Subido
enviado 16 de oct de 2026 · 1 intento
Asesor Comercial 009	Su empresa: ByP Solutions BPO	asesor.comercial009@empowerlinkbpo.net	Buzón EmpowerLink	Subido
enviado 09 de sept de 2026 · 1 intento
Asesor Comercial 009	Su empresa: ByP Solutions BPO	asesor009@bypsolutionsbpo.com	Correo de registro	Subido
enviado 16 de oct de 2026 · 1 intento
Asesor Comercial 009	Su empresa: ByP Solutions BPO	asesor.comercial9@empowerlinkbpo.net	Relacionado	Subido
enviado 16 de oct de 2026 · 1 intento
Asesor Comercial 010	Su empresa: ByP Solutions BPO	asesor.comercial010@empowerlinkbpo.net	Buzón EmpowerLink	Subido
enviado 09 de sept de 2026 · 1 intento
Asesor Comercial 010	Su empresa: ByP Solutions BPO	asesor010@bypsolutionsbpo.com	Correo de registro	Subido
enviado 16 de oct de 2026 · 1 intento
Asesor Comercial 010	Su empresa: ByP Solutions BPO	asesor.comercial10@empowerlinkbpo.com	Relacionado	Subido
enviado 16 de oct de 2026 · 1 intento
Asesor Comercial 010	Su empresa: ByP Solutions BPO	asesor.comercial10@empowerlinkbpo.net	Relacionado	Subido
enviado 16 de oct de 2026 · 1 intento
Asesor Comercial 12	Su gente directa	asesor.comercial12@empowerlinkbpo.net	Buzón EmpowerLink	Subido
enviado 16 de sept de 2026 · 1 intento
Asesor Comercial 12	Su gente directa	asesor012@bypsolutionsbpo.com	Correo de registro	Subido
enviado 16 de oct de 2026 · 1 intento
Asesor Comercial 13	Su empresa: VISETECA CA Suc Maracay	asesor.comercial13@empowerlinkbpo.net	Buzón EmpowerLink	Subido
enviado 24 de sept de 2026 · 1 intento
Asesor Comercial 13	Su empresa: VISETECA CA Suc Maracay	asesor013@bypsolutionsbpo.com	Correo de registro	Subido
enviado 16 de oct de 2026 · 1 intento
Asesor Comercial 14	Su empresa: VISETECA CA Suc Maracay	asesor.comercial14@empowerlinkbpo.net	Buzón EmpowerLink	Subido
enviado 24 de sept de 2026 · 1 intento
Asesor Comercial 14	Su empresa: VISETECA CA Suc Maracay	asesor014@bypsolutionsbpo.com	Correo de registro	Subido
enviado 16 de oct de 2026 · 1 intento
Asesor Comercial 15	Su empresa: VISETECA CA Suc Maracay	asesor.comercial15@empowerlinkbpo.net	Buzón EmpowerLink	Subido
enviado 24 de sept de 2026 · 1 intento
Asesor Comercial 15	Su empresa: VISETECA CA Suc Maracay	asesor015@bypsolutionsbpo.com	Correo de registro	Subido
enviado 16 de oct de 2026 · 1 intento
Asesor Comercial 16	Su empresa: +58Cars	asesor.comercial16@empowerlinkbpo.net	Buzón EmpowerLink	Subido
enviado 24 de sept de 2026 · 1 intento
Asesor Comercial 16	Su empresa: +58Cars	asesor016@bypsolutionsbpo.com	Correo de registro	Subido
enviado 16 de oct de 2026 · 1 intento
Asesor Comercial 17	Su empresa: Inversiones Telotengo CA	asesor.comercial17@empowerlinkbpo.net	Buzón EmpowerLink	Subido
enviado 24 de sept de 2026 · 1 intento
Asesor Comercial 17	Su empresa: Inversiones Telotengo CA	asesor017@bypsolutionsbpo.com	Correo de registro	Subido
enviado 16 de oct de 2026 · 1 intento
Asesor Comercial 18	Su empresa: Doris	asesor018@bypsolutionsbpo.com	Correo de registro	Subido
enviado 16 de oct de 2026 · 1 intento
Asiul Alejandro González Colmenarez	Su gente directa	asiulsocial@gmail.com	Correo de registro	Subido
enviado 16 de oct de 2026 · 1 intento
Bleymer Jose Amador Perdomo	Su empresa: Taller Amador	bleymer.jose@empowerlinkbpo.net	Buzón EmpowerLink	Subido
enviado 04 de nov de 2026 · 1 intento
Bleymer Jose Amador Perdomo	Su empresa: Taller Amador	bleymerjoseperdomo@gmail.com	Correo de registro	Subido
enviado 04 de nov de 2026 · 1 intento
Brandy Yuleixy Cudris Álvarez	Su gente directa	brandy.yuleixy@empowerlinkbpo.net	Buzón EmpowerLink	Subido
enviado 09 de sept de 2026 · 1 intento
Brandy Yuleixy Cudris Álvarez	Su gente directa	bcudris07@gmail.com	Correo de registro	Subido
enviado 16 de oct de 2026 · 1 intento
Carla Borges	Su gente directa	carla.borges@empowerlinkbpo.net	Buzón EmpowerLink	Subido
enviado 09 de sept de 2026 · 1 intento
Carla Borges	Su gente directa	carlaborgesce@gmail.com	Correo de registro	Subido
enviado 16 de oct de 2026 · 1 intento
Carlene Miclos	Su gente directa	carlene.miclos@empowerlinkbpo.net	Buzón EmpowerLink	Subido
enviado 10 de oct de 2026 · 1 intento
Carlene Miclos	Su gente directa	carlene.miclos@icloud.com	Correo de registro	Subido
enviado 16 de oct de 2026 · 1 intento
Carlene Miclos	Su gente directa	sanmatirios@gmail.com	Relacionado	Subido
enviado 26 de nov de 2026 · 1 intento
Carly Planchez	Su gente directa	carly.planchez@empowerlinkbpo.net	Buzón EmpowerLink	Subido
enviado 15 de oct de 2026 · 1 intento
Carly Planchez	Su gente directa	carlypaolaplanchez@gmail.com	Correo de registro	Subido
enviado 16 de oct de 2026 · 1 intento
Carly Planchez	Su gente directa	carlyplanchezsanchez@gmail.com	Relacionado	Subido
enviado 25 de nov de 2026 · 1 intento
Carolina Chalhoub	Su gente directa	carochalhob@hotmail.com	Correo de registro	No se sube
no ha completado sus pasos
Carolina Chalhoub Naffa	Su gente directa	carochalhoub@hotmail.com	Correo de registro	No se sube
no ha completado sus pasos
Claro Enrique Melendez Garcia	Su gente directa	claro.enrique@empowerlinkbpo.net	Buzón EmpowerLink	Subido
enviado 11 de sept de 2026 · 1 intento
Claro Enrique Melendez Garcia	Su gente directa	cek.h20@gmail.com	Correo de registro	Subido
enviado 16 de oct de 2026 · 1 intento
Claudia Martí Bouteau	Su gente directa	claudia.marti@empowerlinkbpo.net	Buzón EmpowerLink	Subido
enviado 01 de oct de 2026 · 1 intento
Claudia Martí Bouteau	Su gente directa	claudiabouteau1@gmail.com	Correo de registro	Subido
enviado 16 de oct de 2026 · 1 intento
Cristian Amador Carpio Torrealba	Su gente directa	cristian.amador@empowerlinkbpo.net	Buzón EmpowerLink	Subido
enviado 10 de sept de 2026 · 1 intento
Cristian Amador Carpio Torrealba	Su gente directa	servicoop2014rl@gmail.com	Correo de registro	Subido
enviado 16 de oct de 2026 · 1 intento
Daniella Guadalupe Moure Pirronello	Su gente directa	daniella.guadalupe@empowerlinkbpo.net	Buzón EmpowerLink	Subido
enviado 13 de oct de 2026 · 1 intento
Daniella Guadalupe Moure Pirronello	Su gente directa	moure207@gmail.com	Correo de registro	Subido
enviado 16 de oct de 2026 · 1 intento
Danielly Sarai Torrealba González	Su gente directa	danielly.torrealba@empowerlinkbpo.net	Buzón EmpowerLink	Subido
enviado 29 de sept de 2026 · 1 intento
Danielly Sarai Torrealba González	Su gente directa	daniellystg@gmail.com	Correo de registro	Subido
enviado 16 de oct de 2026 · 1 intento
David Alejandro Flores Córdoba	Su gente directa	david.alejandro@empowerlinkbpo.net	Buzón EmpowerLink	Subido
enviado 01 de oct de 2026 · 1 intento
David Alejandro Flores Córdoba	Su gente directa	alejandrocordoba2905@gmail.com	Correo de registro	Subido
enviado 16 de oct de 2026 · 1 intento
Dayana Nazareth Mendoza Ovalles	Su gente directa	dayana.nazareth@empowerlinkbpo.net	Buzón EmpowerLink	Subido
enviado 23 de nov de 2026 · 1 intento
Dayana Nazareth Mendoza Ovalles	Su gente directa	dayananazarethmendoza@gmail.com	Correo de registro	Subido
enviado 16 de oct de 2026 · 1 intento
Dayerling Nazareth Morales Núñez	Su gente directa	dayerling.nazareth@empowerlinkbpo.net	Buzón EmpowerLink	Subido
enviado 09 de sept de 2026 · 1 intento
Dayerling Nazareth Morales Núñez	Su gente directa	moralesdayerling5@gmail.com	Correo de registro	Subido
enviado 16 de oct de 2026 · 1 intento
Dayerling Nazareth Morales Núñez	Su gente directa	moralesdayerling61@gmail.com	Relacionado	Subido
enviado 19 de nov de 2026 · 1 intento
Daymir Gabriela Rojas Ceballos	Su gente directa	daymir.gabriela@empowerlinkbpo.net	Buzón EmpowerLink	Subido
enviado 25 de sept de 2026 · 1 intento
Daymir Gabriela Rojas Ceballos	Su gente directa	daymir.rc@gmail.com	Correo de registro	Subido
enviado 16 de oct de 2026 · 1 intento
Dennych Jose Pino Griman	Su gente directa	dennych.jose@empowerlinkbpo.net	Buzón EmpowerLink	Subido
enviado 14 de sept de 2026 · 1 intento
Dennych Jose Pino Griman	Su gente directa	dennychgriman002@gmail.com	Correo de registro	Subido
enviado 16 de oct de 2026 · 1 intento
Dennych Jose Pino Griman	Su gente directa	dennych.jose2@empowerlinkbpo.net	Relacionado	Subido
enviado 27 de oct de 2026 · 1 intento
Dennych Jose Pino Griman	Su gente directa	dennych.tellex@gmail.com	Relacionado	Subido
enviado 04 de nov de 2026 · 1 intento
Diego Enrique Avila Escalona	Su gente directa	diegoe1909@gmail.com	Correo de registro	Subido
enviado 16 de oct de 2026 · 1 intento
Diliangel Andrea Sivira Vendola	Su gente directa	diliangel.andrea@empowerlinkbpo.net	Buzón EmpowerLink	Subido
enviado 24 de sept de 2026 · 1 intento
Diliangel Andrea Sivira Vendola	Su gente directa	diliangelsivirav@gmail.com	Correo de registro	Subido
enviado 16 de oct de 2026 · 1 intento
Diosmary Leorianny Saraiva Torres	Su gente directa	diosmary.leorianny@empowerlinkbpo.net	Buzón EmpowerLink	Subido
enviado 14 de sept de 2026 · 1 intento
Diosmary Leorianny Saraiva Torres	Su gente directa	unaprincesaenamoradadedios@gmail.com	Correo de registro	Subido
enviado 16 de oct de 2026 · 1 intento
Diosmary Leorianny Saraiva Torres	Su gente directa	diosamary761+saraiva@gmail.com	Relacionado	Subido
enviado 13 de nov de 2026 · 1 intento
Diosmary Leorianny Saraiva Torres	Su gente directa	diosmary.leorianny2@empowerlinkbpo.net	Relacionado	Subido
enviado 16 de oct de 2026 · 1 intento
Diosmary Leorianny Saraiva Torres	Su gente directa	edhe0911+hidalgo@gmail.com	Relacionado	Subido
enviado 13 de nov de 2026 · 1 intento
Duglas Torres	Su empresa: Stop Food	duglas.torres@empowerlinkbpo.net	Buzón EmpowerLink	Subido
enviado 19 de oct de 2026 · 1 intento
Duglas Torres	Su empresa: Stop Food	familiatorresalejo@gmail.com	Correo de registro	Subido
enviado 19 de oct de 2026 · 1 intento
Dugleny Valentina Verenzuela Navas	Su gente directa	dugleny.valentina@empowerlinkbpo.net	Buzón EmpowerLink	Subido
enviado 14 de sept de 2026 · 1 intento
Dugleny Valentina Verenzuela Navas	Su gente directa	nirma81@hotmail.com	Correo de registro	Subido
enviado 16 de oct de 2026 · 1 intento
Dugleny Valentina Verenzuela Navas	Su gente directa	dugleny.valentina@empowerlinbpo.net	Relacionado	Subido
enviado 16 de oct de 2026 · 1 intento
Dugleny Valentina Verenzuela Navas	Su gente directa	duglenyveren2007@gmail.com	Relacionado	Subido
enviado 03 de nov de 2026 · 1 intento
Edriani Palomino	Su gente directa	edrianipalomino166@gmail.com	Correo de registro	Subido
enviado 16 de oct de 2026 · 1 intento
Eduard José Rodriguez Velasquez	Su gente directa	rodriguezeduard948@gmail.com	Correo de registro	Subido
enviado 16 de oct de 2026 · 1 intento
Eduvigis Isabel Guareguan Decena	Su gente directa	eduvigis.isabel@empowerlinkbpo.net	Buzón EmpowerLink	Subido
enviado 09 de sept de 2026 · 1 intento
Eduvigis Isabel Guareguan Decena	Su gente directa	eduvigis.guareguan@gmail.com	Correo de registro	Subido
enviado 16 de oct de 2026 · 1 intento
Eliana Morena	Su gente directa	natura.spa@gmail.com	Correo de registro	No se sube
no ha completado sus pasos
Eliana Moreno	Su gente directa	eliana.moreno@empowerlinkbpo.net	Buzón EmpowerLink	Subido
enviado 11 de sept de 2026 · 1 intento
Eliana Moreno	Su gente directa	natura.spavzla@gmail.com	Correo de registro	Subido
enviado 16 de oct de 2026 · 1 intento
Elio Ira Del Carmen Juárez Leon	Su gente directa	elio.ira@empowerlinkbpo.net	Buzón EmpowerLink	Subido
enviado 02 de oct de 2026 · 1 intento
Elio Ira Del Carmen Juárez Leon	Su gente directa	elionira.juarez@bypsolutionsbpo.com	Correo de registro	Subido
enviado 16 de oct de 2026 · 1 intento
Elio Ira Del Carmen Juárez Leon	Su gente directa	elionirajuarez@proton.me	Relacionado	Subido
enviado 24 de nov de 2026 · 1 intento
Elio Ira Del Carmen Juárez Leon	Su gente directa	elionirajuarez404@gmail.com	Relacionado	Subido
enviado 28 de oct de 2026 · 1 intento
Emilia Ramona Rodríguez Robles	Su gente directa	emilia.ramona@empowerlinkbpo.net	Buzón EmpowerLink	Subido
enviado 09 de sept de 2026 · 1 intento
Emilia Ramona Rodríguez Robles	Su gente directa	emirodrirob@gmail.com	Correo de registro	Subido
enviado 16 de oct de 2026 · 1 intento
Emily Herrera Mejias	Su gente directa	emily.herrera@empowerlinkbpo.net	Buzón EmpowerLink	Subido
enviado 09 de oct de 2026 · 1 intento
Emily Herrera Mejias	Su gente directa	emmfitmone@gmail.com	Correo de registro	Subido
enviado 16 de oct de 2026 · 1 intento
Equivel Guzman	Su gente directa	guzmanequi17@gmail.com	Correo de registro	Subido
enviado 16 de oct de 2026 · 1 intento
Estefania De Angelica Henriquez Hernandez	Su gente directa	estefania.de@empowerlinkbpo.net	Buzón EmpowerLink	Subido
enviado 02 de oct de 2026 · 1 intento
Estefania De Angelica Henriquez Hernandez	Su gente directa	tefyhenriquez@gmail.com	Correo de registro	Subido
enviado 16 de oct de 2026 · 1 intento
Fihama Dailys Villarroel Marin	Su gente directa	fihama.dailys@empowerlinkbpo.net	Buzón EmpowerLink	Subido
enviado 15 de sept de 2026 · 1 intento
Fihama Dailys Villarroel Marin	Su gente directa	marinfihama@gmail.com	Correo de registro	Subido
enviado 16 de oct de 2026 · 1 intento
Fihama Dailys Villarroel Marin	Su gente directa	gregoriaespinoza006@gmail.com	Relacionado	Subido
enviado 26 de oct de 2026 · 1 intento
Florimelda Sánchez Sanchez	Su gente directa	florimelda.sanchez@empowerlinkbpo.net	Buzón EmpowerLink	Subido
enviado 24 de sept de 2026 · 1 intento
Florimelda Sánchez Sanchez	Su gente directa	florisanchz@gmail.com	Correo de registro	Subido
enviado 16 de oct de 2026 · 1 intento
Francisco Campos	Su gente directa	francisco.campos@empowerlinkbpo.net	Buzón EmpowerLink	Subido
enviado 02 de oct de 2026 · 1 intento
Francisco Campos	Su gente directa	koky_fecm@hotmail.com	Correo de registro	Subido
enviado 16 de oct de 2026 · 1 intento
Franyelis Bárbara Alexandra Vargas Alvarez	Su gente directa	alvarezbarbara520@gmail.com	Correo de registro	Subido
enviado 16 de oct de 2026 · 1 intento
Gabriela Alejandra Zambrano Pernia	Su gente directa	alejandrazambranop19@gmail.com	Correo de registro	No se sube
no ha completado sus pasos
Gabriela Eduvina Arellano Plaza	Su gente directa	arellanogabriela2026@gmail.com	Correo de registro	Subido
enviado 16 de oct de 2026 · 1 intento
Giovana Nazareth Machado Franco	Su gente directa	giovana.nazareth@empowerlinkbpo.net	Buzón EmpowerLink	Subido
enviado 11 de sept de 2026 · 1 intento
Giovana Nazareth Machado Franco	Su gente directa	machadonazaret16@gmail.com	Correo de registro	Subido
enviado 16 de oct de 2026 · 1 intento
Giovanni Jose Avila Polo	Su gente directa	giovanni18112002@gmail.com	Correo de registro	Subido
enviado 16 de oct de 2026 · 1 intento
Grace Karen Millan Hernandez	Su gente directa	grace.karen@empowerlinkbpo.net	Buzón EmpowerLink	Subido
enviado 17 de oct de 2026 · 1 intento
Grace Karen Millan Hernandez	Su gente directa	kleiyingmc@gmail.com	Correo de registro	Subido
enviado 17 de oct de 2026 · 1 intento
Grace Karen Millan Hernandez	Su gente directa	albagabriel451@gmail.com	Relacionado	Subido
enviado 03 de nov de 2026 · 1 intento
Grace Karen Millan Hernandez	Su gente directa	baby-princess143018@hotmail.com	Relacionado	Subido
enviado 03 de nov de 2026 · 1 intento
Grace Karen Millan Hernandez	Su gente directa	millankaren359@gmail.com	Relacionado	Subido
enviado 17 de oct de 2026 · 1 intento
Iliannys Álvarez	Su gente directa	iliannys.alvarez@empowerlinkbpo.net	Buzón EmpowerLink	Subido
enviado 09 de sept de 2026 · 1 intento
Iliannys Álvarez	Su gente directa	alvarez.e.iliannys.p@gmail.com	Correo de registro	Subido
enviado 16 de oct de 2026 · 1 intento
Jackeline Elizabeth Segovia Pico	Su gente directa	jackeline.elizabeth@empowerlinkbpo.net	Buzón EmpowerLink	Subido
enviado 02 de oct de 2026 · 1 intento
Jackeline Elizabeth Segovia Pico	Su gente directa	jackelinesegovia290581@gmail.com	Correo de registro	Subido
enviado 16 de oct de 2026 · 1 intento
Jenny Josefina Semeco Abreu	Su gente directa	semecojjsa@gmail.com	Correo de registro	Subido
enviado 16 de oct de 2026 · 1 intento
Jesús Guillen	Su gente directa	jesus.guillen@empowerlinkbpo.net	Buzón EmpowerLink	Subido
enviado 09 de sept de 2026 · 1 intento
Jesús Guillen	Su gente directa	jesus.guillen_@hotmail.com	Correo de registro	Subido
enviado 16 de oct de 2026 · 1 intento
Jesus Rodriguez	Su empresa: +58Cars	jesus.rodriguez2@empowerlinkbpo.net	Buzón EmpowerLink	Subido
enviado 25 de nov de 2026 · 1 intento
Jesus Rodriguez	Su empresa: +58Cars	mas58cars@gmail.com	Correo de registro	Subido
enviado 25 de nov de 2026 · 1 intento
Jesus Rodriguez	Su empresa: +58Cars	sotoalvarezantoniojesus@gmail.com	Relacionado	Subido
enviado 25 de nov de 2026 · 1 intento
Jesus Rodriguez Rodriguez	Su empresa: +58Cars	jesus.rodriguez@empowerlinkbpo.net	Buzón EmpowerLink	Subido
enviado 15 de oct de 2026 · 1 intento
Jesus Rodriguez Rodriguez	Su empresa: +58Cars	r9jrod@gmail.com	Correo de registro	Subido
enviado 16 de oct de 2026 · 1 intento
Jonathan Jose Ruiz Perez	Su gente directa	jonathan.jose@empowerlinkbpo.net	Buzón EmpowerLink	Subido
enviado 09 de sept de 2026 · 1 intento
Jonathan Jose Ruiz Perez	Su gente directa	jjrp25869@gmail.com	Correo de registro	Subido
enviado 16 de oct de 2026 · 1 intento
Jonathan Jose Ruiz Perez	Su gente directa	moraniuvilis3@gmail.com	Relacionado	Subido
enviado 16 de oct de 2026 · 1 intento
Jorge Luis Nuñez Padrón	Su gente directa	jorge.luis@empowerlinkbpo.net	Buzón EmpowerLink	Subido
enviado 13 de oct de 2026 · 1 intento
Jorge Luis Nuñez Padrón	Su gente directa	jfnunezoficial@gmail.com	Correo de registro	Subido
enviado 16 de oct de 2026 · 1 intento
José Alcalá	Su gente directa	jose.alcala@empowerlinkbpo.net	Buzón EmpowerLink	Subido
enviado 07 de oct de 2026 · 1 intento
José Alcalá	Su gente directa	jdamphotography2612@gmail.com	Correo de registro	Subido
enviado 16 de oct de 2026 · 1 intento
José Alejandro Romero Da Silva	Su gente directa	jose.alejandro@empowerlinkbpo.net	Buzón EmpowerLink	Subido
enviado 09 de sept de 2026 · 1 intento
José Alejandro Romero Da Silva	Su gente directa	josedasilva13072008@gmail.com	Correo de registro	Subido
enviado 16 de oct de 2026 · 1 intento
José Daniel Méndez Vivas	Su gente directa	jose.daniel2@empowerlinkbpo.net	Buzón EmpowerLink	Subido
enviado 05 de oct de 2026 · 1 intento
José Daniel Méndez Vivas	Su gente directa	d.jodanielm@gmail.com	Correo de registro	Subido
enviado 16 de oct de 2026 · 1 intento
José Daniel Méndez Vivas	Su gente directa	isabellitavivas2020@gmail.com	Relacionado	Subido
enviado 16 de oct de 2026 · 1 intento
José Daniel Méndez Vivas	Su gente directa	jose.daniel1@empowerlinkbpo.net	Relacionado	Subido
enviado 16 de oct de 2026 · 1 intento
José Gamez	Su gente directa	gamezgregor40@gmail.com	Correo de registro	No se sube
no ha completado sus pasos
José Gamez	Su gente directa	josegamezunico@gmail.com	Relacionado	No se sube
no ha completado sus pasos
José Gamez Gamez	Su gente directa	jose.gamez@empowerlinkbpo.net	Buzón EmpowerLink	Subido
enviado 22 de sept de 2026 · 1 intento
José Gamez Gamez	Su gente directa	gregorgamez40@gmail.com	Correo de registro	Subido
enviado 16 de oct de 2026 · 1 intento
Jose Gregorio Pino Pimentel	Su empresa: Empresas Polar	jose.gregorio2@empowerlinkbpo.net	Buzón EmpowerLink	Subido
enviado 19 de nov de 2026 · 1 intento
Jose Gregorio Pino Pimentel	Su empresa: Empresas Polar	jgpp8262@gmail.com	Correo de registro	Subido
enviado 19 de nov de 2026 · 1 intento
Jose Leonardo Quintero Torres	Su empresa: Doris	jose.leonardo@empowerlinkbpo.net	Buzón EmpowerLink	Subido
enviado 05 de oct de 2026 · 1 intento
Jose Leonardo Quintero Torres	Su empresa: Doris	jlqt8210@gmail.com	Correo de registro	Subido
enviado 16 de oct de 2026 · 1 intento
Jose Leonardo Quintero Torres	Su empresa: Doris	jose.leonardo@empowerlinkbpo.com	Relacionado	Subido
enviado 16 de oct de 2026 · 1 intento
Jose Luis Suarez	Su gente directa	digiuseppebruno32@gmail.com	Correo de registro	Subido
enviado 16 de oct de 2026 · 1 intento
Josseline Cristtina Loyo Loyo	Su gente directa	josselinemakeup@gmail.com	Correo de registro	Subido
enviado 16 de oct de 2026 · 1 intento
Juan Carlos Prado Music	Su empresa: Buen clima Caracas	juan.carlos5@empowerlinkbpo.net	Buzón EmpowerLink	Subido
enviado 20 de nov de 2026 · 1 intento
Juan Carlos Prado Music	Su empresa: Buen clima Caracas	nino1267@hotmail.com	Correo de registro	Subido
enviado 20 de nov de 2026 · 1 intento
Juan Manuel Perez Marcano	Su gente directa	juan.manuel@empowerlinkbpo.net	Buzón EmpowerLink	Subido
enviado 16 de oct de 2026 · 1 intento
Juan Manuel Perez Marcano	Su gente directa	juanmanuelperezmarcano@gmail.com	Correo de registro	Subido
enviado 16 de oct de 2026 · 1 intento
Juan Pablo Martínez Depablos	Su gente directa	juan.pablo2@empowerlinkbpo.net	Buzón EmpowerLink	Subido
enviado 10 de sept de 2026 · 1 intento
Juan Pablo Martínez Depablos	Su gente directa	pablodepablos171@gmail.com	Correo de registro	Subido
enviado 16 de oct de 2026 · 1 intento
Karen Eloisa Cordero Figueroa	Su gente directa	kcordero7@gmail.com	Correo de registro	No se sube
no ha completado sus pasos
Karisma Andreina Mijares Graterol	Su gente directa	karisma.andreina@empowerlinkbpo.net	Buzón EmpowerLink	Subido
enviado 15 de sept de 2026 · 1 intento
Karisma Andreina Mijares Graterol	Su gente directa	karismamijares09@gmail.com	Correo de registro	Subido
enviado 16 de oct de 2026 · 1 intento
Katheryn Sabrina Linares Camargo	Su gente directa	katheryn.sabrina@empowerlinkbpo.net	Buzón EmpowerLink	Subido
enviado 10 de oct de 2026 · 1 intento
Katheryn Sabrina Linares Camargo	Su gente directa	katherynlinares2105@gmail.com	Correo de registro	Subido
enviado 16 de oct de 2026 · 1 intento
Keila Del Valle Montilla Chacon	Su gente directa	keila.del@empowerlinkbpo.net	Buzón EmpowerLink	Subido
enviado 07 de oct de 2026 · 1 intento
Keila Del Valle Montilla Chacon	Su gente directa	keilachacon@gmail.com	Correo de registro	Subido
enviado 16 de oct de 2026 · 1 intento
Kevin Eduardo Ledezma Ortega	Su gente directa	kevinlak@gmail.com	Correo de registro	No se sube
no ha completado sus pasos
Kevin Eduardo Ledezma Ortega	Su gente directa	kevinlak298@gmail.com	Correo de registro	Subido
enviado 16 de oct de 2026 · 1 intento
Kevin Rodriguez	Su empresa: MecaGarage	kevinmecaia@proton.com	Correo de registro	No se sube
no ha completado sus pasos
Kevin Rodriguez	Su empresa: MecaGarage	kevin.rodriguez@empowerlinkbpo.net	Buzón EmpowerLink	Subido
enviado 02 de nov de 2026 · 1 intento
Kevin Rodriguez	Su empresa: MecaGarage	kevinmecaia@proton.me	Correo de registro	Subido
enviado 02 de nov de 2026 · 1 intento
Laura Virginia Melendez Castillo	Su gente directa	laura.virginia@empowerlinkbpo.net	Buzón EmpowerLink	Subido
enviado 09 de sept de 2026 · 1 intento
Laura Virginia Melendez Castillo	Su gente directa	melendezlaura@hotmail.com	Correo de registro	Subido
enviado 16 de oct de 2026 · 1 intento
Leannys Fernanda Paris Delgado	Su gente directa	leanfernanda45@gmail.com	Correo de registro	Subido
enviado 16 de oct de 2026 · 1 intento
Leorianny Colina Morales	Su gente directa	leorianny.colina@empowerlinkbpo.net	Buzón EmpowerLink	Subido
enviado 02 de oct de 2026 · 1 intento
Leorianny Colina Morales	Su gente directa	leorianny_bcm@hotmail.com	Correo de registro	Subido
enviado 16 de oct de 2026 · 1 intento
Liliana Vanessa Castro Pereira	Su gente directa	liliana.vanessa@empowerlinkbpo.net	Buzón EmpowerLink	Subido
enviado 09 de sept de 2026 · 1 intento
Liliana Vanessa Castro Pereira	Su gente directa	vanessacastrop96@gmail.com	Correo de registro	Subido
enviado 16 de oct de 2026 · 1 intento
Lina Cabral	Su gente directa	lina.cabral@empowerlinkbpo.net	Buzón EmpowerLink	Subido
enviado 17 de sept de 2026 · 1 intento
Lina Cabral	Su gente directa	linacabral@yahoo.com	Correo de registro	Subido
enviado 16 de oct de 2026 · 1 intento
Lina Cabral	Su gente directa	linacabral34@gmail.com	Relacionado	Subido
enviado 16 de oct de 2026 · 1 intento
Lonthemary Valentina Plaza Pierluissi	Su gente directa	lonthemary.valentina@empowerlinkbpo.net	Buzón EmpowerLink	Subido
enviado 09 de oct de 2026 · 1 intento
Lonthemary Valentina Plaza Pierluissi	Su gente directa	lonthemaryplaza@bypsolutionsbpo.com	Correo de registro	Subido
enviado 16 de oct de 2026 · 1 intento
Lonthemary Valentina Plaza Pierluissi	Su gente directa	lonthemaryplaza@gmail.com	Relacionado	Subido
enviado 28 de oct de 2026 · 1 intento
Lorena Manaure	Su gente directa	lorenamanaure46@gmail.com	Correo de registro	Subido
enviado 16 de oct de 2026 · 1 intento
Luis Adrián Barboza Gaviria	Su gente directa	luis.adrian@empowerlinkbpo.net	Buzón EmpowerLink	Subido
enviado 21 de sept de 2026 · 1 intento
Luis Adrián Barboza Gaviria	Su gente directa	adrianbarboza90@gmail.com	Correo de registro	Subido
enviado 16 de oct de 2026 · 1 intento
Luis Diaz	Su gente directa	luis.diaz@empowerlinkbpo.net	Buzón EmpowerLink	Subido
enviado 17 de sept de 2026 · 1 intento
Luis Diaz	Su gente directa	lddm.1000@gmail.com	Correo de registro	Subido
enviado 16 de oct de 2026 · 1 intento
Luis Diaz	Su gente directa	luis.diaz2@empowerlinkbpo.net	Relacionado	Subido
enviado 16 de oct de 2026 · 1 intento
Luis Diaz	Su gente directa	luisddm.10000@gmail.com	Relacionado	Subido
enviado 16 de oct de 2026 · 1 intento
Luis Escobar	Su gente directa	luis.escobar@empowerlinkbpo.net	Buzón EmpowerLink	Subido
enviado 24 de sept de 2026 · 1 intento
Luis Escobar	Su gente directa	luisescobarsecundario@gmail.com	Correo de registro	Subido
enviado 16 de oct de 2026 · 1 intento
Luis Felipe Planas Diaz	Su empresa: Barberia	luis.felipe@empowerlinkbpo.net	Buzón EmpowerLink	Subido
enviado 08 de oct de 2026 · 1 intento
Luis Felipe Planas Diaz	Su empresa: Barberia	felipeplanas36@gmail.com	Correo de registro	Subido
enviado 16 de oct de 2026 · 1 intento
Luis Miguel Villegas Olarte	Su empresa: VISETECA CA Suc Maracay	luis.miguel@empowerlinkbpo.net	Buzón EmpowerLink	Subido
enviado 21 de oct de 2026 · 1 intento
Luis Miguel Villegas Olarte	Su empresa: VISETECA CA Suc Maracay	visetecagmcay2026@gmail.com	Correo de registro	Subido
enviado 21 de oct de 2026 · 1 intento
Luis Miguel Villegas Olarte	Su empresa: VISETECA CA Suc Maracay	visetecagmcay@gmail.com	Relacionado	Subido
enviado 21 de oct de 2026 · 1 intento
Luisana Gabriela Delgado Perez	Su gente directa	luisana.gabriela@empowerlinkbpo.net	Buzón EmpowerLink	Subido
enviado 21 de sept de 2026 · 1 intento
Luisana Gabriela Delgado Perez	Su gente directa	luisanadelgado1010@gmail.com	Correo de registro	Subido
enviado 16 de oct de 2026 · 1 intento
Luz Neyis Polo Avendaño	Su gente directa	luzpolo071@gmail.com	Correo de registro	Subido
enviado 16 de oct de 2026 · 1 intento
Maite Lorena Chacon Macias	Su gente directa	maite.lorena@empowerlinkbpo.net	Buzón EmpowerLink	Subido
enviado 09 de sept de 2026 · 1 intento
Maite Lorena Chacon Macias	Su gente directa	mchaconmacias@gmail.com	Correo de registro	Subido
enviado 16 de oct de 2026 · 1 intento
Maite Lorena Chacon Macias	Su gente directa	maite.lorena2@empowerlinkbpo.net	Relacionado	Subido
enviado 17 de oct de 2026 · 1 intento
Manuel Hernandez Martinez	Su gente directa	manuel.hernandez@empowerlinkbpo.net	Buzón EmpowerLink	Subido
enviado 09 de sept de 2026 · 1 intento
Manuel Hernandez Martinez	Su gente directa	manuisrahernandez@gmail.com	Correo de registro	Subido
enviado 16 de oct de 2026 · 1 intento
Manuel Hernandez Martinez	Su gente directa	manuel_hernandez@outlook.com	Relacionado	Subido
enviado 28 de oct de 2026 · 1 intento
Manuel Hernandez Martinez	Su gente directa	trabajarytrabajarmh@gmail.com	Relacionado	Subido
enviado 03 de nov de 2026 · 1 intento
Maria Alejandra Ramirez Marquez	Su gente directa	maria.alejandra3@empowerlinkbpo.net	Buzón EmpowerLink	Subido
enviado 02 de oct de 2026 · 1 intento
Maria Alejandra Ramirez Marquez	Su gente directa	maalejandraramirezmarquez@gmail.com	Correo de registro	Subido
enviado 16 de oct de 2026 · 1 intento
Maria Davila	Su gente directa	maria.davila@empowerlinkbpo.net	Buzón EmpowerLink	Subido
enviado 01 de oct de 2026 · 1 intento
Maria Davila	Su gente directa	mariadavilarrojo@gmail.com	Correo de registro	Subido
enviado 16 de oct de 2026 · 1 intento
Maria Del Valle Villegas De Torin	Su gente directa	maria.del@empowerlinkbpo.net	Buzón EmpowerLink	Subido
enviado 02 de oct de 2026 · 1 intento
Maria Del Valle Villegas De Torin	Su gente directa	villegas140577@gmail.com	Correo de registro	Subido
enviado 16 de oct de 2026 · 1 intento
María Eloísa Medina Hernández	Su gente directa	maria.eloisa@empowerlinkbpo.net	Buzón EmpowerLink	Subido
enviado 09 de sept de 2026 · 1 intento
María Eloísa Medina Hernández	Su gente directa	mariamedinahernandez7@gmail.com	Correo de registro	Subido
enviado 16 de oct de 2026 · 1 intento
Maria Fernanda Ramirez	Su gente directa	maria.fernanda@empowerlinkbpo.net	Buzón EmpowerLink	Subido
enviado 15 de sept de 2026 · 1 intento
Maria Fernanda Ramirez	Su gente directa	maferr97@hotmail.com	Correo de registro	Subido
enviado 16 de oct de 2026 · 1 intento
María Guadalupe Ledezma Rodríguez	Su gente directa	maria.guadalupe@empowerlinkbpo.net	Buzón EmpowerLink	Subido
enviado 08 de oct de 2026 · 1 intento
María Guadalupe Ledezma Rodríguez	Su gente directa	marialupitalr04@gmail.com	Correo de registro	Subido
enviado 16 de oct de 2026 · 1 intento
María José Márquez Rea	Su gente directa	maria.jose@empowerlinkbpo.net	Buzón EmpowerLink	Subido
enviado 22 de sept de 2026 · 1 intento
María José Márquez Rea	Su gente directa	marijorea@icloud.com	Correo de registro	Subido
enviado 16 de oct de 2026 · 1 intento
Maria Paulina Porras Rios	Su gente directa	maria.paulina@empowerlinkbpo.net	Buzón EmpowerLink	Subido
enviado 28 de sept de 2026 · 1 intento
Maria Paulina Porras Rios	Su gente directa	mariapaulinaporrascp@gmail.com	Correo de registro	Subido
enviado 16 de oct de 2026 · 1 intento
Maria Paulina Porras Rios	Su gente directa	mariapaulinaporrascm@gmail.com	Relacionado	Subido
enviado 28 de oct de 2026 · 1 intento
María Valera	Su gente directa	mariajosevaleramedi22@gmail.com	Correo de registro	Subido
enviado 16 de oct de 2026 · 1 intento
Maria Victoria Chirinos Rivas	Su gente directa	maria.victoria@empowerlinkbpo.net	Buzón EmpowerLink	Subido
enviado 06 de oct de 2026 · 1 intento
Maria Victoria Chirinos Rivas	Su gente directa	japamalamv87@gmail.com	Correo de registro	Subido
enviado 16 de oct de 2026 · 1 intento
Mariangel Gabriela Espejo Moreno	Su gente directa	mirrormg24@gmail.com	Correo de registro	Subido
enviado 16 de oct de 2026 · 1 intento
Mariangela Navarro Pecorelli	Su gente directa	mariangela.navarro@empowerlinkbpo.net	Buzón EmpowerLink	Subido
enviado 04 de oct de 2026 · 1 intento
Mariangela Navarro Pecorelli	Su gente directa	mariangelanavarropecorelli@gmail.com	Correo de registro	Subido
enviado 16 de oct de 2026 · 1 intento
Marianny Gabriela Bejarano Moreno	Su gente directa	marianny.gabriela@empowerlinkbpo.net	Buzón EmpowerLink	Subido
enviado 09 de sept de 2026 · 1 intento
Marianny Gabriela Bejarano Moreno	Su gente directa	marygabygrupo@gmail.com	Correo de registro	Subido
enviado 16 de oct de 2026 · 1 intento
Marianny Gabriela Bejarano Moreno	Su gente directa	mariannybejaranovzla@gmail.com	Relacionado	Subido
enviado 20 de nov de 2026 · 1 intento
Marianny Goyo	Su gente directa	marianny.goyo@empowerlinkbpo.net	Buzón EmpowerLink	Subido
enviado 25 de sept de 2026 · 1 intento
Marianny Goyo	Su gente directa	marianny.goyo@bypsolutionsbpo.com	Correo de registro	Subido
enviado 16 de oct de 2026 · 1 intento
Marianny Nayielin Bolivar Prieto	Su gente directa	marianny.nayielin@empowerlinkbpo.net	Buzón EmpowerLink	Subido
enviado 29 de sept de 2026 · 1 intento
Marianny Nayielin Bolivar Prieto	Su gente directa	mariannyp260@gmail.com	Correo de registro	Subido
enviado 16 de oct de 2026 · 1 intento
Mariea Prueba	Su gente directa	betancourt21arguello@gmail.com	Correo de registro	No se sube
no ha completado sus pasos
Mariela Jose Patiño Ugas	Su gente directa	mariela.jose@empowerlinkbpo.net	Buzón EmpowerLink	Subido
enviado 01 de oct de 2026 · 1 intento
Mariela Jose Patiño Ugas	Su gente directa	marii.ugas05@gmail.com	Correo de registro	Subido
enviado 16 de oct de 2026 · 1 intento
Mariela Jose Patiño Ugas	Su gente directa	marielxispatino@gmail.com	Relacionado	Subido
enviado 12 de nov de 2026 · 1 intento
Mariely Romero Romero	Su gente directa	mariely.romero@empowerlinkbpo.net	Buzón EmpowerLink	Subido
enviado 14 de sept de 2026 · 1 intento
Mariely Romero Romero	Su gente directa	laflaka56@gmail.com	Correo de registro	Subido
enviado 16 de oct de 2026 · 1 intento
Maylex Albani Gil Marchena	Su gente directa	maylex.albani@empowerlinkbpo.net	Buzón EmpowerLink	Subido
enviado 07 de oct de 2026 · 1 intento
Maylex Albani Gil Marchena	Su gente directa	maylexgil4@gmail.com	Correo de registro	Subido
enviado 16 de oct de 2026 · 1 intento
Melissa Goncalves Pereira	Su gente directa	melygp14@gmail.com	Correo de registro	Subido
enviado 16 de oct de 2026 · 1 intento
Mia Azucena Almeida	Su gente directa	vivenesmia4@gmail.com	Correo de registro	Subido
enviado 16 de oct de 2026 · 1 intento
Michelle Carolina Hurtado Flores	Su gente directa	michelle.carolina@empowerlinkbpo.net	Buzón EmpowerLink	Subido
enviado 09 de sept de 2026 · 1 intento
Michelle Carolina Hurtado Flores	Su gente directa	michellechurtadof@gmail.com	Correo de registro	Subido
enviado 16 de oct de 2026 · 1 intento
Michelle Carolina Hurtado Flores	Su gente directa	vmagency360@gmail.com	Relacionado	Subido
enviado 25 de nov de 2026 · 1 intento
Miguel Alberto Alvarez Moreno	Su empresa: INVERSIONES ALKO, C.A	miguel.alberto@empowerlinkbpo.net	Buzón EmpowerLink	Subido
enviado 13 de nov de 2026 · 1 intento
Miguel Alberto Alvarez Moreno	Su empresa: INVERSIONES ALKO, C.A	miguelalbertoalvarez2@gmail.com	Correo de registro	Subido
enviado 13 de nov de 2026 · 1 intento
Miguel Angel Correa Rebolledo	Su gente directa	miguel.angel@empowerlinkbpo.net	Buzón EmpowerLink	Subido
enviado 09 de sept de 2026 · 1 intento
Miguel Angel Correa Rebolledo	Su gente directa	tuber1508@gmail.com	Correo de registro	Subido
enviado 16 de oct de 2026 · 1 intento
Moira Nazari Realza Pinto	Su gente directa	moira.nazari@empowerlinkbpo.net	Buzón EmpowerLink	Subido
enviado 09 de sept de 2026 · 1 intento
Moira Nazari Realza Pinto	Su gente directa	moirarealza@gmail.com	Correo de registro	Subido
enviado 16 de oct de 2026 · 1 intento
Naty Guedez	Su empresa: Stop Food	naty.guedez@empowerlinkbpo.net	Buzón EmpowerLink	Subido
enviado 19 de oct de 2026 · 1 intento
Naty Guedez	Su empresa: Stop Food	norjelisobrax@gmail.com	Correo de registro	Subido
enviado 19 de oct de 2026 · 1 intento
Nicole Cesin Cesín	Su gente directa	nicole.cesin@gmail.com	Correo de registro	Subido
enviado 16 de oct de 2026 · 1 intento
Nicole Rodríguez	Su gente directa	nicole.elisa2125@gmail.com	Correo de registro	Subido
enviado 16 de oct de 2026 · 1 intento
Norjelis Alejo	Su empresa: Stop Food	norjelis.alejo@empowerlinkbpo.net	Buzón EmpowerLink	Subido
enviado 19 de oct de 2026 · 1 intento
Norjelis Alejo	Su empresa: Stop Food	norjelisa@gmail.com	Correo de registro	Subido
enviado 19 de oct de 2026 · 1 intento
Odalys Victoria Nava Reverol	Su gente directa	odalys.victoria@empowerlinkbpo.net	Buzón EmpowerLink	Subido
enviado 10 de sept de 2026 · 1 intento
Odalys Victoria Nava Reverol	Su gente directa	ovnr03@gmail.com	Correo de registro	Subido
enviado 16 de oct de 2026 · 1 intento
Odarby Jiménez	Su empresa: Doris	odarby.jimenez@empowerlinkbpo.net	Buzón EmpowerLink	Subido
enviado 05 de oct de 2026 · 1 intento
Odarby Jiménez	Su empresa: Doris	odarbytho@gmail.com	Correo de registro	Subido
enviado 16 de oct de 2026 · 1 intento
Oliver Javier Rojas Pérez	Su gente directa	oliver.javier@empowerlinkbpo.net	Buzón EmpowerLink	Subido
enviado 01 de oct de 2026 · 1 intento
Oliver Javier Rojas Pérez	Su gente directa	oliverrojas1395@gmail.com	Correo de registro	Subido
enviado 16 de oct de 2026 · 1 intento
Oliver Javier Rojas Pérez	Su gente directa	tamboressoncaribedecagua@gmail.com	Relacionado	Subido
enviado 12 de nov de 2026 · 1 intento
Omahylerson Andres Urbina Maestre	Su gente directa	ourbinamaestre@gmail.com	Correo de registro	Subido
enviado 16 de oct de 2026 · 1 intento
Oscar Alejandro Perez Leon	Su gente directa	oleon9900@gmail.com	Correo de registro	Subido
enviado 16 de oct de 2026 · 1 intento
Oscar David Flores Henriquez	Su gente directa	oscar.david@empowerlinkbpo.net	Buzón EmpowerLink	Subido
enviado 03 de oct de 2026 · 1 intento
Oscar David Flores Henriquez	Su gente directa	oscardavidhenriquez@gmail.com	Correo de registro	Subido
enviado 16 de oct de 2026 · 1 intento
Oscar David Flores Henriquez	Su gente directa	oscarfloreshenriquez9@gmail.com	Relacionado	Subido
enviado 26 de nov de 2026 · 29 intentos
Rebeca Andreina Wiher Acosta	Su gente directa	rebecawiher_08@hotmail.com	Correo de registro	No se sube
no ha completado sus pasos
Richard Ali Araque Martinez	Su gente directa	richard.ali@empowerlinkbpo.net	Buzón EmpowerLink	Subido
enviado 18 de sept de 2026 · 1 intento
Richard Ali Araque Martinez	Su gente directa	richardaraque42@gmail.com	Correo de registro	Subido
enviado 16 de oct de 2026 · 1 intento
Richard Moises Gonzalez Lobaton	Su gente directa	richard.moises@empowerlinkbpo.net	Buzón EmpowerLink	Subido
enviado 03 de oct de 2026 · 1 intento
Richard Moises Gonzalez Lobaton	Su gente directa	richardgonzalez.iugt@gmail.com	Correo de registro	Subido
enviado 16 de oct de 2026 · 1 intento
Richard Rafael Andrade Pinto	Su gente directa	richard.rafael@empowerlinkbpo.net	Buzón EmpowerLink	Subido
enviado 05 de oct de 2026 · 1 intento
Richard Rafael Andrade Pinto	Su gente directa	richardandrade330@gmail.com	Correo de registro	Subido
enviado 16 de oct de 2026 · 1 intento
Roger Mendez	Su gente directa	roger.mendez@empowerlinkbpo.net	Buzón EmpowerLink	Subido
enviado 14 de sept de 2026 · 1 intento
Roger Mendez	Su gente directa	rogerantoniomendez@gmail.com	Correo de registro	Subido
enviado 16 de oct de 2026 · 1 intento
Ronny Jose Bravo Ramos	Su gente directa	ronny.jose@empowerlinkbpo.net	Buzón EmpowerLink	Subido
enviado 09 de oct de 2026 · 1 intento
Ronny Jose Bravo Ramos	Su gente directa	ronnybravo2027@gmail.com	Correo de registro	Subido
enviado 16 de oct de 2026 · 1 intento
Rosanyelis Del Valle Silva Ochoa	Su gente directa	rosanyelisochoa10@gmail.com	Correo de registro	Subido
enviado 16 de oct de 2026 · 1 intento
Rosmary Ramírez	Su gente directa	rosmary.ramirez@empowerlinkbpo.net	Buzón EmpowerLink	Subido
enviado 08 de oct de 2026 · 1 intento
Rosmary Ramírez	Su gente directa	rosmary11@gmail.com	Correo de registro	Subido
enviado 16 de oct de 2026 · 1 intento
Roxi Yuneidy Salas De Aranguren	Su gente directa	roxi.yuneidy@empowerlinkbpo.net	Buzón EmpowerLink	Subido
enviado 09 de oct de 2026 · 1 intento
Roxi Yuneidy Salas De Aranguren	Su gente directa	roxisalas6@gmail.com	Correo de registro	Subido
enviado 16 de oct de 2026 · 1 intento
Ruben Enrique Molina Lanz	Su gente directa	ruben.enrique@empowerlinkbpo.net	Buzón EmpowerLink	Subido
enviado 25 de sept de 2026 · 1 intento
Ruben Enrique Molina Lanz	Su gente directa	rubenmolinalanz@gmail.com	Correo de registro	Subido
enviado 16 de oct de 2026 · 1 intento
Sabrina Isabel Gomez Mayorga	Su gente directa	sabrinaigm98@gmail.com	Correo de registro	Subido
enviado 16 de oct de 2026 · 1 intento
Samuel Jose Rivas Julio	Su gente directa	samuelrivas750@gmail.com	Correo de registro	No se sube
no ha completado sus pasos
Sara Rebeca Peña Gonzalez	Su gente directa	sara.rebeca@empowerlinkbpo.net	Buzón EmpowerLink	Subido
enviado 16 de oct de 2026 · 1 intento
Sara Rebeca Peña Gonzalez	Su gente directa	lexsara0905@gmail.com	Correo de registro	Subido
enviado 16 de oct de 2026 · 1 intento
Serverlyn Herrera Reveron	Su gente directa	serverlyn.herrera@empowerlinkbpo.net	Buzón EmpowerLink	Subido
enviado 11 de sept de 2026 · 1 intento
Serverlyn Herrera Reveron	Su gente directa	serverlynherrera1995@gmail.com	Correo de registro	Subido
enviado 16 de oct de 2026 · 1 intento
Siulangel D'alto	Su gente directa	siulangel.d@empowerlinkbpo.net	Buzón EmpowerLink	Subido
enviado 10 de sept de 2026 · 1 intento
Siulangel D'alto	Su gente directa	siulangeldalto.lv@gmail.com	Correo de registro	Subido
enviado 16 de oct de 2026 · 1 intento
Solnais Rodríguez	Su gente directa	rodriguezsolnais@gmail.com	Correo de registro	Subido
enviado 16 de oct de 2026 · 1 intento
Stephanie Felix	Su gente directa	stephanie.felix@empowerlinkbpo.net	Buzón EmpowerLink	Subido
enviado 02 de oct de 2026 · 1 intento
Stephanie Felix	Su gente directa	333felixmarquez@gmail.com	Correo de registro	Subido
enviado 16 de oct de 2026 · 1 intento
Tayron Gabriel Alvarez Mata	Su gente directa	tayron.gabriel@empowerlinkbpo.net	Buzón EmpowerLink	Subido
enviado 30 de sept de 2026 · 1 intento
Tayron Gabriel Alvarez Mata	Su gente directa	tayrongaboalvarez@gmail.com	Correo de registro	Subido
enviado 16 de oct de 2026 · 1 intento
Tayron Gabriel Alvarez Mata	Su gente directa	matamata1313y@gmail.com	Relacionado	Subido
enviado 23 de nov de 2026 · 1 intento
Tayron Gabriel Alvarez Mata	Su gente directa	matayoscary9@gmail.com	Relacionado	Subido
enviado 23 de nov de 2026 · 1 intento
Tayron Gabriel Alvarez Mata	Su gente directa	yroalayos42@gmail.com	Relacionado	Subido
enviado 23 de nov de 2026 · 1 intento
Thomas Emilio Parra Bejas	Su gente directa	thomas.emilio@empowerlinkbpo.net	Buzón EmpowerLink	Subido
enviado 02 de oct de 2026 · 1 intento
Thomas Emilio Parra Bejas	Su gente directa	thomasparra7@gmail.com	Correo de registro	Subido
enviado 16 de oct de 2026 · 1 intento
Valeria Carolina López Barcelo	Su gente directa	valeria.carolina@empowerlinkbpo.net	Buzón EmpowerLink	Subido
enviado 09 de sept de 2026 · 1 intento
Valeria Carolina López Barcelo	Su gente directa	valeriabarcelo2003@icloud.com	Correo de registro	Subido
enviado 16 de oct de 2026 · 1 intento
Valeria Nathaly Muñoz Requena	Su gente directa	valeria.nathaly@empowerlinkbpo.net	Buzón EmpowerLink	Subido
enviado 15 de sept de 2026 · 1 intento
Valeria Nathaly Muñoz Requena	Su gente directa	valeriamunozuniversidad@gmail.com	Correo de registro	Subido
enviado 16 de oct de 2026 · 1 intento
Venecia Natali Reyes Reyes	Su gente directa	venecia.natali@empowerlinkbpo.net	Buzón EmpowerLink	Subido
enviado 16 de oct de 2026 · 1 intento
Venecia Natali Reyes Reyes	Su gente directa	venecianrr2006@icloud.com	Correo de registro	Subido
enviado 16 de oct de 2026 · 1 intento
Veronica Alexandra Gomez Flores	Su gente directa	veronica.alexandra@empowerlinkbpo.net	Buzón EmpowerLink	Subido
enviado 09 de oct de 2026 · 1 intento
Veronica Alexandra Gomez Flores	Su gente directa	veroalexgf13@gmail.com	Correo de registro	Subido
enviado 16 de oct de 2026 · 1 intento
Victoria Garnique Garnique	Su empresa: VGnails Las uñas de vicky	victoria.garnique@empowerlinkbpo.net	Buzón EmpowerLink	Subido
enviado 11 de oct de 2026 · 1 intento
Victoria Garnique Garnique	Su empresa: VGnails Las uñas de vicky	victoriagarnique2@gmail.com	Correo de registro	Subido
enviado 16 de oct de 2026 · 1 intento
Viviana Gómez	Su gente directa	vivianagomezv92@gmail.com	Correo de registro	Subido
enviado 16 de oct de 2026 · 1 intento
Waleska Carolina Arguelles Cárdenas	Su gente directa	waleska.carolina@empowerlinkbpo.net	Buzón EmpowerLink	Subido
enviado 09 de sept de 2026 · 1 intento
Waleska Carolina Arguelles Cárdenas	Su gente directa	arguelleswaleska@gmail.com	Correo de registro	Subido
enviado 16 de oct de 2026 · 1 intento
Wendy Samantha Lovera Hernandez	Su gente directa	wendy.samantha@empowerlinkbpo.net	Buzón EmpowerLink	Subido
enviado 09 de sept de 2026 · 1 intento
Wendy Samantha Lovera Hernandez	Su gente directa	wendylovera49@gmail.com	Correo de registro	Subido
enviado 16 de oct de 2026 · 1 intento
Wendy Samantha Lovera Hernandez	Su gente directa	wendy.samantha2@empowerlinkbpo.net	Relacionado	Subido
enviado 16 de oct de 2026 · 1 intento
William Gregory Toro Meza	Su gente directa	william.gregory@empowerlinkbpo.net	Buzón EmpowerLink	Subido
enviado 24 de sept de 2026 · 1 intento
William Gregory Toro Meza	Su gente directa	gregorytoro95@gmail.com	Correo de registro	Subido
enviado 16 de oct de 2026 · 1 intento
William Gregory Toro Meza	Su gente directa	subirfotosn2@gmail.com	Relacionado	Subido
enviado 13 de nov de 2026 · 1 intento
Willian Daniel Bejarano Linarez	Su gente directa	willian.daniel@empowerlinkbpo.net	Buzón EmpowerLink	Subido
enviado 16 de oct de 2026 · 1 intento
Willian Daniel Bejarano Linarez	Su gente directa	bejaranowillians822@gmail.com	Correo de registro	Subido
enviado 16 de oct de 2026 · 1 intento
Wilter Jose Martinez Manaure	Su gente directa	wilter.jose@empowerlinkbpo.net	Buzón EmpowerLink	Subido
enviado 24 de sept de 2026 · 1 intento
Wilter Jose Martinez Manaure	Su gente directa	wiltermanaure107@gmail.com	Correo de registro	Subido
enviado 16 de oct de 2026 · 1 intento
Yadilmar Peñaloza Moncada	Su gente directa	yadilmar.penaloza@empowerlinkbpo.net	Buzón EmpowerLink	Subido
enviado 09 de sept de 2026 · 1 intento
Yadilmar Peñaloza Moncada	Su gente directa	yadilmarpm@gmail.com	Correo de registro	Subido
enviado 16 de oct de 2026 · 1 intento
Yalimar Hernandez	Su gente directa	yalimar.hernandez@empowerlinkbpo.net	Buzón EmpowerLink	Subido
enviado 01 de oct de 2026 · 1 intento
Yalimar Hernandez	Su gente directa	yalimarhernandez12002@gmail.com	Correo de registro	Subido
enviado 16 de oct de 2026 · 1 intento
Yamel Desiree Rovaina Blanco	Su gente directa	yamel.desiree@empowerlinkbpo.net	Buzón EmpowerLink	Subido
enviado 14 de sept de 2026 · 1 intento
Yamel Desiree Rovaina Blanco	Su gente directa	desireerb11@gmail.com	Correo de registro	Subido
enviado 16 de oct de 2026 · 1 intento
Yamel Desiree Rovaina Blanco	Su gente directa	rovainaemilyn@gmail.com	Relacionado	Subido
enviado 09 de nov de 2026 · 1 intento
Yannelys Yamali Montilla	Su gente directa	montillayannelys9@gmail.com	Correo de registro	No se sube
no ha completado sus pasos
Yannelys Yamali Montilla	Su gente directa	yannelys.yamali@empowerlinkbpo.net	Buzón EmpowerLink	Subido
enviado 01 de oct de 2026 · 1 intento
Yannelys Yamali Montilla	Su gente directa	montillayannelys38@gmail.com	Correo de registro	Subido
enviado 16 de oct de 2026 · 1 intento
Yannelys Yamali Montilla	Su gente directa	montillayannelys57@gmail.com	Relacionado	Subido
enviado 29 de oct de 2026 · 1 intento
Yannelys Yamali Montilla	Su gente directa	yannelys.yamali2@empowerlinkbpo.net	Relacionado	Subido
enviado 16 de oct de 2026 · 1 intento
Yonaiker Antonio Acuña Gimenez	Su gente directa	yonaiker.antonio@empowerlinkbpo.net	Buzón EmpowerLink	Subido
enviado 14 de sept de 2026 · 1 intento
Yonaiker Antonio Acuña Gimenez	Su gente directa	yonaikera2015@gmail.com	Correo de registro	Subido
enviado 16 de oct de 2026 · 1 intento
Ysabella Ysaura Montero Acevedo	Su gente directa	ysabella.ysaura@empowerlinkbpo.net	Buzón EmpowerLink	Subido
enviado 09 de oct de 2026 · 1 intento
Ysabella Ysaura Montero Acevedo	Su gente directa	ysabellamontero007@gmail.com	Correo de registro	Subido
enviado 16 de oct de 2026 · 1 intento
Yusbely Rángel Sánchez	Su gente directa	yuspau1999@gmail.com	Correo de registro	Subido
enviado 16 de oct de 2026 · 1 intento
Zarais Carolina Melean Argüelles	Su gente directa	meleanzarais@gmail.com	Correo de registro	Subido
enviado 16 de oct de 2026 · 1 intento`;

// Parse the data
const lines = rawData.split('\n');
const entries = [];
let currentPersona = null;

for (let i = 0; i < lines.length; i++) {
  const line = lines[i].trim();
  
  // Skip metadata lines
  if (line.startsWith('enviado ') || 
      line === 'no ha completado sus pasos' ||
      line === 'Subido' ||
      line === 'No se sube' ||
      line === 'Buzón EmpowerLink' ||
      line === 'Correo de registro' ||
      line === 'Relacionado' ||
      line === 'Correos' ||
      !line) {
    continue;
  }
  
  // Check if this line has tabs (data row)
  const parts = line.split('\t');
  if (parts.length >= 4) {
    const persona = parts[0].trim();
    const email = parts[2].trim();
    const tipo = parts[3].trim();
    
    if (persona && email && email.includes('@')) {
      currentPersona = persona;
      entries.push({
        minute_email: email.toLowerCase(),
        podio_agent: persona,
        note: `tipo: ${tipo}`
      });
    }
  }
}

// Deduplicate by minute_email (PK)
const seen = new Set();
const uniqueEntries = entries.filter(e => {
  if (seen.has(e.minute_email)) return false;
  seen.add(e.minute_email);
  return true;
});

console.log(`Total entries parsed: ${entries.length}`);
console.log(`Unique emails: ${uniqueEntries.length}`);

// Generate SQL
const sqlLines = [
  '-- Populate eod_agent_aliases from EmpowerLink roster',
  '-- Generated automatically',
  '',
  'INSERT INTO public.eod_agent_aliases (minute_email, podio_agent, note) VALUES'
];

const valueLines = uniqueEntries.map((e, i) => {
  const email = e.minute_email.replace(/'/g, "''");
  const agent = e.podio_agent.replace(/'/g, "''");
  const note = e.note.replace(/'/g, "''");
  const comma = i === uniqueEntries.length - 1 ? ';' : ',';
  return `  ('${email}', '${agent}', '${note}')${comma}`;
});

sqlLines.push(...valueLines);
sqlLines.push('');
sqlLines.push('ON CONFLICT (minute_email) DO UPDATE SET');
sqlLines.push('  podio_agent = EXCLUDED.podio_agent,');
sqlLines.push("  note = CASE WHEN public.eod_agent_aliases.note LIKE 'empresa-%' THEN public.eod_agent_aliases.note ELSE EXCLUDED.note END;");

const sql = sqlLines.join('\n');

// Write to file
const outputPath = path.join(__dirname, '..', 'supabase', 'migrations', `20261127130000_eod_agent_aliases_empowerlink.sql`);
fs.writeFileSync(outputPath, sql);
console.log(`\nSQL written to: ${outputPath}`);

// Also print first 20 for verification
console.log('\nFirst 20 entries:');
uniqueEntries.slice(0, 20).forEach(e => {
  console.log(`  ${e.minute_email} -> ${e.podio_agent} (${e.note})`);
});