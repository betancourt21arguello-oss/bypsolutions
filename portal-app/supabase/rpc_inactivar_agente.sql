CREATE OR REPLACE FUNCTION rpc_inactivar_agente(p_nombre text)
RETURNS jsonb AS $$
DECLARE
  agente_record agentes%ROWTYPE;
  result jsonb;
BEGIN
  -- Get the agent record
  SELECT * INTO agente_record FROM agentes WHERE nombre = p_nombre;
  
  -- Insert into descalificados table from agente record
  INSERT INTO descalificados (name, whatsapp)
  VALUES (agente_record.nombre, agente_record.whatsapp);
  
  -- Update agentes table: set supervisor to null and estado to 'Sin supervisor'
  UPDATE agentes SET supervisor = NULL, estado = 'Sin supervisor' WHERE nombre = p_nombre;
  
  -- Return success status
  result := jsonb_build_object('success', true, 'message', 'Agente marcado como descalificado');
  
  RETURN result;
EXCEPTION
  WHEN OTHERS THEN
    result := jsonb_build_object('success', false, 'message', SQLERRM);
    RETURN result;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;