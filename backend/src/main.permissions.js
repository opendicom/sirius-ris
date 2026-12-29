//--------------------------------------------------------------------------------------------------------------------//
// MAIN PERMISSIONS - RABC RULES:
// This module establishes the rules that will be applied in the RABC middleware.
//--------------------------------------------------------------------------------------------------------------------//
//Set user role permissions:
const rolePermissions = {
    // Superusuario:
    1: {
        people                  : ['find', 'findOne', 'insert', 'update', 'delete'],
        users                   : ['find', 'findOne', 'findByService', 'findByBranch', 'findByRoleInReport', 'insert', 'update', 'delete', 'updateSettings'],            
        logs                    : ['find', 'findOne'],
        sessions                : ['find', 'findOne', 'delete'],
        modalities              : ['find', 'findOne', 'insert', 'update', 'delete'],
        organizations           : ['find', 'findOne', 'insert', 'update', 'delete'],
        branches                : ['find', 'findOne', 'insert', 'update', 'delete', 'generateApiKey'],
        services                : ['find', 'findOne', 'insert', 'update', 'delete'],
        equipments              : ['find', 'findOne', 'insert', 'update', 'delete'],
        slots                   : ['find', 'findOne', 'insert', 'update', 'delete', 'batch/insert', 'batch/delete'],
        slots_templates         : ['find', 'findOne', 'insert', 'update', 'delete', 'apply'],
        procedures              : ['find', 'findOne', 'insert', 'update', 'delete'],
        procedure_categories    : ['find', 'findOne', 'insert', 'update', 'delete', 'batch/delete'],
        files                   : ['find', 'findOne', 'insert', 'delete', 'batch/delete'],
        appointments            : ['find', 'findOne', 'insert', 'update', 'delete'],
        appointments_drafts     : ['find', 'findOne', 'insert', 'delete'],
        appointment_requests    : ['find', 'findOne', 'insert', 'update', 'delete'],
        mwl                     : ['insert'],
        pathologies             : ['find', 'findOne', 'insert', 'update', 'delete'],
        performing              : ['find', 'findOne', 'insert', 'update', 'delete', 'findLockers', 'complete-insert'],
        reports                 : ['find', 'findOne', 'insert', 'update', 'delete', 'authenticate', 'setPathologies'],
        signatures              : ['find', 'findOne', 'insert', 'delete'],
        mail                    : ['send'],
        exporter                : ['reports'],
        wezen                   : ['studyToken'],
        stats                   : ['appointment_requests', 'appointments', 'performing', 'reports', 'organizations', 'avg-delay-appointment', 'avg-delay-reports'],
        boards                  : ['find', 'findOne', 'insert', 'update', 'delete'],
        check_in_boards         : ['find', 'findOne', 'insert', 'update', 'delete']
    },

    // Administrador:
    2: {
        people                  : ['find', 'findOne', 'insert', 'update'],
        users                   : ['find', 'findOne', 'findByService', 'findByBranch', 'findByRoleInReport', 'insert', 'update', 'updateSettings'],
        logs                    : ['find', 'findOne'],
        sessions                : ['find', 'findOne'],
        modalities              : ['find', 'findOne'],
        organizations           : ['find', 'findOne'],
        branches                : ['find', 'findOne'],
        services                : ['find', 'findOne', 'insert', 'update'],
        equipments              : ['find', 'findOne'],
        slots                   : ['find', 'findOne', 'insert', 'update', 'delete', 'batch/insert', 'batch/delete'],
        slots_templates         : ['find', 'findOne', 'insert', 'update', 'delete', 'apply'],
        procedures              : ['find', 'findOne', 'insert', 'update', 'delete'],
        procedure_categories    : ['find', 'findOne', 'insert', 'update', 'delete', 'batch/delete'],
        files                   : ['find', 'findOne', 'insert', 'delete', 'batch/delete'],
        appointments            : ['find', 'findOne', 'insert', 'update'],
        appointments_drafts     : ['find', 'findOne', 'insert', 'delete'],
        appointment_requests    : ['find', 'findOne', 'insert', 'update', 'delete'],
        mwl                     : ['insert'],
        pathologies             : ['find', 'findOne', 'insert', 'update'],
        performing              : ['find', 'findOne', 'insert', 'update', 'findLockers', 'complete-insert'],
        reports                 : ['find', 'findOne', 'insert', 'update', 'setPathologies'],
        signatures              : ['find', 'findOne'],
        mail                    : ['send'],
        exporter                : [],
        wezen                   : ['studyToken'],
        stats                   : ['appointment_requests', 'appointments', 'performing', 'reports', 'organizations', 'avg-delay-appointment', 'avg-delay-reports'],
        boards                  : ['find', 'findOne', 'insert', 'update', 'delete'],
        check_in_boards         : ['find', 'findOne', 'insert', 'update', 'delete']
    },

    // Supervisor:
    3: {
        people                  : ['find', 'findOne'],
        users                   : ['find', 'findOne', 'findByService', 'findByBranch', 'findByRoleInReport', 'updateSettings'],
        logs                    : [],
        sessions                : [],
        modalities              : ['find', 'findOne'],
        organizations           : ['find', 'findOne'],
        branches                : ['find', 'findOne'],
        services                : ['find', 'findOne'],
        equipments              : ['find', 'findOne'],
        slots                   : ['find', 'findOne'],
        slots_templates         : ['find', 'findOne'],
        procedures              : ['find', 'findOne'],
        procedure_categories    : ['find', 'findOne'],
        files                   : ['find', 'findOne', 'insert', 'delete', 'batch/delete'],
        appointments            : ['find', 'findOne'],
        appointments_drafts     : [],
        appointment_requests    : ['find', 'findOne'],
        mwl                     : [],
        pathologies             : ['find', 'findOne'],
        performing              : ['find', 'findOne', 'findLockers'],
        reports                 : ['find', 'findOne', 'insert', 'update', 'authenticate', 'setPathologies'],
        signatures              : ['find', 'findOne', 'insert'],
        mail                    : [],
        exporter                : [],
        wezen                   : ['studyToken'],
        stats                   : [],
        boards                  : [],
        check_in_boards         : []
    },

    // Médico:
    4: {
        people                  : ['find', 'findOne'],
        users                   : ['find', 'findOne', 'findByService', 'findByBranch', 'findByRoleInReport', 'updateSettings'],
        logs                    : [],
        sessions                : [],
        modalities              : ['find', 'findOne'],
        organizations           : ['find', 'findOne'],
        branches                : ['find', 'findOne'],
        services                : ['find', 'findOne'],
        equipments              : ['find', 'findOne'],
        slots                   : ['find', 'findOne'],
        slots_templates         : ['find', 'findOne'],
        procedures              : ['find', 'findOne'],
        procedure_categories    : ['find', 'findOne'],
        files                   : ['find', 'findOne', 'insert', 'delete', 'batch/delete'],
        appointments            : ['find', 'findOne'],
        appointments_drafts     : [],
        appointment_requests    : [],
        mwl                     : [],
        pathologies             : ['find', 'findOne'],
        performing              : ['find', 'findOne'],
        reports                 : ['find', 'findOne', 'insert', 'update', 'setPathologies'],
        signatures              : ['find', 'findOne'],
        mail                    : [],
        exporter                : [],
        wezen                   : ['studyToken'],
        stats                   : [],
        boards                  : [],
        check_in_boards         : []
    },

    // Técnico:
    5: {
        people                  : ['find', 'findOne'],
        users                   : ['find', 'findOne', 'findByService', 'findByBranch', 'findByRoleInReport', 'updateSettings'],
        logs                    : [],
        sessions                : [],
        modalities              : ['find', 'findOne'],
        organizations           : ['find', 'findOne'],
        branches                : ['find', 'findOne'],
        services                : ['find', 'findOne'],
        equipments              : ['find', 'findOne'],
        slots                   : ['find', 'findOne'],
        slots_templates         : ['find', 'findOne'],
        procedures              : ['find', 'findOne'],
        procedure_categories    : ['find', 'findOne'],
        files                   : ['find', 'findOne', 'insert', 'delete', 'batch/delete'],
        appointments            : ['find', 'findOne', 'update'],
        appointments_drafts     : [],
        appointment_requests    : [],
        mwl                     : ['insert'],
        pathologies             : ['find', 'findOne'],
        performing              : ['find', 'findOne', 'update'],
        reports                 : [],
        signatures              : [],
        mail                    : [],
        exporter                : [],
        wezen                   : ['studyToken'],
        stats                   : [],
        boards                  : [],
        check_in_boards         : []
    },

    // Enfermero:
    6: {
        people                  : ['find', 'findOne'],
        users                   : ['find', 'findOne', 'findByService', 'findByBranch', 'findByRoleInReport', 'updateSettings'],
        logs                    : [],
        sessions                : [],
        modalities              : ['find', 'findOne'],
        organizations           : ['find', 'findOne'],
        branches                : ['find', 'findOne'],
        services                : ['find', 'findOne'],
        equipments              : ['find', 'findOne'],
        slots                   : ['find', 'findOne'],
        slots_templates         : ['find', 'findOne'],
        procedures              : ['find', 'findOne'],
        procedure_categories    : ['find', 'findOne'],
        files                   : ['find', 'findOne', 'insert', 'delete', 'batch/delete'],
        appointments            : ['find', 'findOne', 'update'],
        appointments_drafts     : [],
        appointment_requests    : [],
        mwl                     : [],
        pathologies             : ['find', 'findOne'],
        performing              : ['find', 'findOne', 'update'],
        reports                 : [],
        signatures              : [],
        mail                    : [],
        exporter                : [],
        wezen                   : ['studyToken'],
        stats                   : [],
        boards                  : [],
        check_in_boards         : []
    },

    // Coordinador:
    7: {
        people                  : ['find', 'findOne', 'insert', 'update'],
        users                   : ['find', 'findOne', 'findByService', 'findByBranch', 'findByRoleInReport', 'insert', 'update', 'updateSettings'],
        logs                    : [],
        sessions                : [],
        modalities              : ['find', 'findOne'],
        organizations           : ['find', 'findOne'],
        branches                : ['find', 'findOne'],
        services                : ['find', 'findOne'],
        equipments              : ['find', 'findOne'],
        slots                   : ['find', 'findOne', 'insert', 'update', 'delete', 'batch/insert', 'batch/delete'],
        slots_templates         : ['find', 'findOne', 'insert', 'update', 'delete', 'apply'],
        procedures              : ['find', 'findOne'],
        procedure_categories    : ['find', 'findOne'],
        files                   : ['find', 'findOne', 'insert', 'delete', 'batch/delete'],
        appointments            : ['find', 'findOne', 'insert', 'update'],
        appointments_drafts     : ['find', 'findOne', 'insert', 'delete'],
        appointment_requests    : ['find', 'findOne', 'update'],
        mwl                     : [],
        pathologies             : ['find', 'findOne'],
        performing              : ['find', 'findOne'],
        reports                 : [],
        signatures              : [],
        mail                    : ['send'],
        exporter                : [],
        wezen                   : [],
        stats                   : [],
        boards                  : [],
        check_in_boards         : []
    },

    // Recepcionista:
    8: {
        people                  : ['find', 'findOne'],
        users                   : ['find', 'findOne', 'findByService', 'findByBranch', 'findByRoleInReport', 'updateSettings'],
        logs                    : [],
        sessions                : [],
        modalities              : ['find', 'findOne'],
        organizations           : ['find', 'findOne'],
        branches                : ['find', 'findOne'],
        services                : ['find', 'findOne'],
        equipments              : ['find', 'findOne'],
        slots                   : ['find', 'findOne'],
        slots_templates         : ['find', 'findOne'],
        procedures              : ['find', 'findOne'],
        procedure_categories    : ['find', 'findOne'],
        files                   : ['find', 'findOne', 'insert', 'delete', 'batch/delete'],
        appointments            : ['find', 'findOne', 'update'],
        appointments_drafts     : [],
        appointment_requests    : [],
        mwl                     : ['insert'],
        pathologies             : ['find', 'findOne'],
        performing              : ['find', 'findOne', 'insert', 'update'],
        reports                 : [],
        signatures              : [],
        mail                    : [],
        exporter                : [],
        wezen                   : [],
        stats                   : [],
        boards                  : ['find', 'findOne'],
        check_in_boards         : ['find', 'findOne', 'insert', 'update', 'delete']
    },

    // Paciente:
    9: {
        people                  : [],
        users                   : [],
        logs                    : [],
        modalities              : ['find', 'findOne'],
        organizations           : ['find', 'findOne'],
        branches                : ['find', 'findOne'],
        services                : ['find', 'findOne'],
        equipments              : ['find', 'findOne'],
        slots                   : ['find', 'findOne'],
        slots_templates         : [],
        procedures              : ['find', 'findOne'],
        procedure_categories    : ['find', 'findOne'],
        files                   : [],
        appointments            : ['find', 'findOne'],
        appointments_drafts     : [],
        appointment_requests    : [],
        mwl                     : [],
        pathologies             : ['find', 'findOne'],
        performing              : ['find', 'findOne'],
        reports                 : ['find', 'findOne'],
        signatures              : ['find', 'findOne'],
        mail                    : [],
        exporter                : [],
        wezen                   : ['studyToken'],
        stats                   : [],
        boards                  : [],
        check_in_boards         : []
    },

    // Funcional [Empty role for concessions (Generic user)]:
    10: {
        people                  : [],
        users                   : [],            
        logs                    : [],
        sessions                : [],
        modalities              : [],
        organizations           : [],
        branches                : [],
        services                : [],
        equipments              : [],
        slots                   : [],
        slots_templates         : [],
        procedures              : [],
        procedure_categories    : [],
        files                   : [],
        appointments            : [],
        appointments_drafts     : [],
        appointment_requests    : [],
        mwl                     : [],
        pathologies             : [],
        performing              : [],
        reports                 : [],
        signatures              : [],
        mail                    : [],
        exporter                : [],
        wezen                   : [],
        stats                   : [],
        boards                  : [],
        check_in_boards         : []
    }
}

//Set user concessions:
const concessionPermissions = {
    // 1 : Gestión de turnos:
    1: {
        slots                   : ['find', 'findOne', 'insert', 'update', 'delete', 'batch/insert', 'batch/delete'],
        slots_templates         : ['find', 'findOne', 'insert', 'update', 'delete', 'apply'],
    },

    // 2 : Gestión de citas:
    2: {
        people                  : ['find', 'findOne', 'insert', 'update'],
        users                   : ['find', 'findOne', 'findByService', 'findByBranch', 'findByRoleInReport', 'insert', 'update'],
        slots                   : ['find', 'findOne'],
        slots_templates         : ['find', 'findOne'],
        appointments            : ['find', 'findOne', 'insert', 'update'],
        appointments_drafts     : ['find', 'findOne', 'insert', 'delete'],
        appointment_requests    : ['find', 'findOne', 'update'],
        performing              : ['find', 'findOne'],
        mail                    : ['send']
    },

    // 3 : Calendario de citas:
    3: {
        slots                   : ['find', 'findOne'],
        slots_templates         : ['find', 'findOne'],
        appointments            : ['find', 'findOne'],
        appointments_drafts     : ['find', 'findOne']
    },

    // 4 : Gestión de recepciones:
    4: {
        appointments            : ['find', 'findOne'],
        mwl                     : ['insert'],
        performing              : ['find', 'findOne', 'insert', 'update']
    },

    // 5 : Gestión de estudios:
    5: {
        users                   : ['find', 'findOne', 'findByService', 'findByBranch', 'findByRoleInReport'],
        files                   : ['find', 'findOne', 'insert', 'delete', 'batch/delete'],
        appointments            : ['find', 'findOne', 'update'],
        pathologies             : ['find', 'findOne'],
        performing              : ['find', 'findOne', 'insert', 'update'],
        reports                 : ['find', 'findOne'],
        signatures              : ['find', 'findOne']
    },

    // 6 : Gestión de informes:
    6: {
        users                   : ['find', 'findOne', 'findByService', 'findByBranch', 'findByRoleInReport'],
        files                   : ['find', 'findOne', 'insert', 'delete', 'batch/delete'],
        appointments            : ['find', 'findOne'],
        pathologies             : ['find', 'findOne'],
        performing              : ['find', 'findOne'],
        reports                 : ['find', 'findOne', 'insert', 'update', 'setPathologies'],
        signatures              : ['find', 'findOne']
    },

    // 7 : Firmar informes:
    7: {
        users                   : ['find', 'findOne', 'findByService', 'findByBranch', 'findByRoleInReport'],
        appointments            : ['find', 'findOne'],
        pathologies             : ['find', 'findOne'],
        performing              : ['find', 'findOne'],
        reports                 : ['find', 'findOne'],
        signatures              : ['find', 'findOne', 'insert']
    },

    // 8 : Autenticar informes:
    8: {
        users                   : ['find', 'findOne', 'findByService', 'findByBranch', 'findByRoleInReport'],
        appointments            : ['find', 'findOne'],
        pathologies             : ['find', 'findOne'],
        performing              : ['find', 'findOne'],
        reports                 : ['find', 'findOne', 'authenticate'],
        signatures              : ['find', 'findOne']
    },

    // 9 : Enmendar informes:
    // This concession depends on being a Supervisor, Médico or higher user or having the '6' concession [Gestión de informes].
    9: {
        reports                 : ['insert']
    },

    // 10 : Acceso a logs del usuario (Frontend concession):
    10: {
        logs                    : ['find', 'findOne']
    },

    // 11 : Acceso a logs de elementos (Frontend concession):
    11: {
        logs                    : ['find', 'findOne']
    },

    // 12 : Reenvío de correos:
    12: {
        mail                    : ['send']
    },

    // 13 : Gestión de solicitudes:
    13: {
        appointment_requests    : ['find', 'findOne', 'insert', 'update']
    },

    // 14 : Búsquedas avanzadas:
    14: {
        users                   : ['find', 'findOne', 'findByService', 'findByBranch', 'findByRoleInReport'],
        reports                 : ['find', 'findOne']
    },
    
    // 15 : Estadísticas sobre solicitudes:
    15: {
        stats                   : ['appointment_requests']
    },

    // 16 : Estadísticas sobre citas:
    16: {
        stats                   : ['appointments']
    },

    // 17 : Estadísticas sobre estudios:
    17: {
        stats                   : ['performing']
    },

    // 18 : Estadísticas sobre informes:
    18: {
        stats                   : ['reports']
    },

    // 19 : Estadísticas sobre la organización:
    19: {
        stats                   : ['organizations']
    },

    // 20 : Acceso al módulo de exportación (Backend access only):
    20: {
        exporter                : ['reports']
    },

    // 21 : Acceso al servicio de imágenes del PACS.
    21: {
        wezen                   : ['studyToken']
    },

    // 22 : Edición de identificación de pacientes:
    22: {
        people                  : ['find', 'findOne', 'update'],
        users                   : ['find', 'findOne', 'update'],
    },

    // 23 : Sobreagenda (Overbooking):
    23: {
        appointments            : ['find', 'findOne', 'insert', 'update'],
        appointments_drafts     : ['find', 'findOne', 'insert', 'delete'],
    },
    
    // 24 : Listados de facturación (Performing -> 5 : Gestión de estudios):
    24: {
        users                   : ['find', 'findOne', 'findByService', 'findByBranch', 'findByRoleInReport'],
        files                   : ['find', 'findOne', 'insert', 'delete', 'batch/delete'],
        appointments            : ['find', 'findOne', 'update'],
        pathologies             : ['find', 'findOne'],
        performing              : ['find', 'findOne', 'insert', 'update'],
        reports                 : ['find', 'findOne'],
        signatures              : ['find', 'findOne']
    },

    // 25 : Acceso a casilleros de informes:
    25: {
        performing              : ['findLockers'],
        users                   : ['findByBranch']
    },

    // 26 : Estadísticas de cálculo de demoras en citas:
    26: {
        stats                   : ['avg-delay-appointment']
    },

    // 27 : Estadísticas de cálculo de demoras en informes:
    27: {
        stats                   : ['avg-delay-reports']
    },

    // 28 : Gestión de salas de esperas:
    28: {
        boards                  : ['find', 'findOne'],
        check_in_boards         : ['find', 'findOne', 'insert', 'update', 'delete']
    }
}
//--------------------------------------------------------------------------------------------------------------------//


//--------------------------------------------------------------------------------------------------------------------//
//Export permissions:
module.exports = {
    rolePermissions,
    concessionPermissions
};
//--------------------------------------------------------------------------------------------------------------------//