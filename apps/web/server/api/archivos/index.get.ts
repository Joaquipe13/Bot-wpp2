export default endpoint('archivos.gestionar', async () => {
	const biblioteca = useBiblioteca();
	return { ...(await biblioteca.listar()), usaDrive: biblioteca.usaDrive };
});
